import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function edit(page: Page, body: string) {
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(body);
  await expect(page.getByTestId('preview-pane')).toContainText(body);
}

for (const key of ['files', 'currentDocument', 'profileV3']) {
  test(`corrupt ${key} is preserved and downloadable`, async ({ page }) => {
    await page.addInitScript(k => localStorage.setItem(k, 'broken JSON'), key);
    await page.goto('/');
    await expect(page.getByRole('alert', {name:'Storage recovery'})).toContainText(key);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download recovery data' }).click();
    expect((await download).suggestedFilename()).toBe('dillinger-recovery.json');
    expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe('broken JSON');
  });
}

test('missing files recovers a valid orphaned selection', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('currentDocument', JSON.stringify({id:'a', title:'Only draft', body:'Surviving text', createdAt:'2026-01-01'})));
  await page.goto('/');
  await expect(page.getByTestId('preview-pane')).toContainText('Surviving text');
});

for (const key of ['files', 'currentDocument']) {
  test(`failure at ${key} does not acknowledge the write; retry commits`, async ({ page }) => {
    await page.addInitScript(k => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === k && !sessionStorage.getItem('allow')) throw new DOMException('full', 'QuotaExceededError');
        return write.call(this, name, value);
      };
    }, key);
    await page.goto('/');
    await edit(page, 'Draft retained');
    await page.getByRole('button', { name: 'Save session' }).click();
    await expect(page.getByRole('alert', {name:'Storage recovery'})).toContainText('space');
    await expect(page.getByText('Documents saved', { exact:true })).toHaveCount(0);
    await expect(page.getByText('Saved', { exact:true })).toHaveCount(0);
    await page.evaluate(() => sessionStorage.setItem('allow','1'));
    await page.getByRole('button', { name: 'Retry save' }).click();
    await expect(page.getByText('Saved', { exact:true })).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('preview-pane')).toContainText('Draft retained');
  });
}

test('denied write after hydration exports the unsaved Markdown', async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => { Storage.prototype.setItem = () => {throw new DOMException('denied','SecurityError');}; });
  await edit(page, 'Keep this exact draft');
  await page.getByRole('button', {name:'Save session'}).click();
  await expect(page.getByRole('alert',{name:'Storage recovery'})).toContainText('write failed');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download current Markdown'}).click();
  expect(await readFile((await (await downloaded).path())!, 'utf8')).toBe('Keep this exact draft');
  await expect(page.getByText('Saved',{exact:true})).toHaveCount(0);
});

test('denied storage offers retry without destructive reset', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {get() {throw new DOMException('denied','SecurityError');}}));
  await page.goto('/');
  await expect(page.getByRole('alert', {name:'Storage recovery'})).toContainText('permissions');
  await expect(page.getByRole('button',{name:'Retry loading'})).toBeVisible();
  await expect(page.getByText('Saved',{exact:true})).toHaveCount(0);
});

test('a stale second tab cannot overwrite a committed change', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Save session'}).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('files'))).not.toBeNull();
  const second = await context.newPage(); await second.goto('/');
  await second.getByTestId('preview-pane').getByRole('heading',{name:'Welcome to Dillinger'}).waitFor();
  await edit(page, 'First tab'); await page.getByRole('button',{name:'Save session'}).click();
  await edit(second, 'Second tab');
  await expect(second.getByRole('alert', {name:'Storage recovery'})).toContainText('another tab');
  expect(await second.evaluate(() => JSON.parse(localStorage.getItem('files')!)[0].body)).toBe('First tab');
  await expect(second.getByRole('button',{name:'Download recovery data'})).toBeVisible();
});

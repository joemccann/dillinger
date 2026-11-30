import { expect, test } from '@playwright/test';

const docs = ['One','Two'].map(title => ({id:title,title,body:title,createdAt:'2026-01-01'}));
test('switch before debounce does not misdirect the pending edit', async ({page}) => {
  await page.addInitScript(d => { if (!localStorage.files) localStorage.files = JSON.stringify(d); }, docs);
  await page.goto('/');
  await page.locator('.monaco-editor .view-lines').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText('# Edited One');
  await page.getByRole('button',{name:'Toggle sidebar'}).click(); await page.getByRole('button',{name:'Two',exact:true}).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.currentDocument).id)).toBe('Two');
  await page.reload();
  await expect(page.getByTestId('preview-pane')).toHaveText('Two');
  expect(await page.evaluate(() => JSON.parse(localStorage.files).map((d:{body:string})=>d.body))).toEqual(['# Edited One','Two']);
});

test('dirty edits warn before navigation and a hidden tab flushes autosave', async ({page}) => {
  await page.goto('/');
  await page.locator('.monaco-editor .view-lines').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText('Pending autosave');
  expect(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', {cancelable:true})))).toBe(true);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', {value:true}); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByText('Saved',{exact:true})).toBeVisible();
  await page.reload(); await expect(page.getByTestId('preview-pane')).toHaveText('Pending autosave');
});

test('interrupted legacy write exposes both copies and preserves original bytes', async ({page}) => {
  await page.addInitScript(d => {localStorage.files=JSON.stringify(d); localStorage.currentDocument=JSON.stringify({...d[0],body:'Older selection'});}, docs);
  await page.goto('/'); await expect(page.getByRole('alert',{name:'Storage recovery'})).toContainText('differs');
  await expect(page.getByTestId('preview-pane')).toHaveText('One');
  await page.getByRole('button',{name:'Toggle sidebar'}).click(); await page.getByRole('button',{name:'One (recovered copy)'}).click();
  await expect(page.getByTestId('preview-pane')).toHaveText('Older selection');
  expect(await page.evaluate(()=>JSON.parse(localStorage.files).length)).toBe(2);
});

import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('ships only public editor assets and serves a real 404', async ({ request }) => {
  expect(readdirSync('dist/holm').sort()).toEqual(['api', 'holm.generated.json', 'holm.json', 'holm.symbol.svg', 'web']);
  expect(readdirSync('dist/holm/api')).toEqual(['main.js']);
  expect(readFileSync('dist/holm/api/main.js', 'utf8')).toBe(readFileSync('holm/api/main.js', 'utf8'));
  const icons = ['apple-touch-icon.png', 'favicon.ico', 'favicon.png', 'favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'manifest.webmanifest', 'social_preview.png'];
  expect(readdirSync('dist/holm/web').sort()).toEqual(['404.html', 'ai', 'assets', 'compare', 'features', 'guide', 'index.html', 'integrations', 'notices', ...icons].sort());
  const identity = JSON.parse(readFileSync('dist/holm/holm.generated.json', 'utf8'));
  expect(Object.keys(identity.outputs).sort()).toEqual(icons.map(name => `web/${name}`).sort());
  for (const name of icons) {
    const digest = createHash('sha256').update(readFileSync(`dist/holm/web/${name}`)).digest('hex');
    expect(identity.outputs[`web/${name}`]).toBe(`sha256:${digest}`);
  }
  expect(readFileSync('dist/holm/web/notices/Dillinger-MIT.txt')).toEqual(readFileSync('LICENSE'));
  expect(readFileSync('dist/holm/web/notices/bundled-dependencies.txt', 'utf8')).toContain('monaco-editor');
  for (const dir of ['ai', 'features', 'guide', 'integrations']) {
    expect(readdirSync(`dist/holm/web/${dir}`)).toEqual(['index.html']);
  }
  const comparisons = ['hackmd', 'markdownlivepreview', 'marklivedit', 'stackedit', 'typora'];
  expect(readdirSync('dist/holm/web/compare').sort()).toEqual([...comparisons, 'index.html'].sort());
  for (const dir of comparisons) expect(readdirSync(`dist/holm/web/compare/${dir}`)).toEqual(['index.html']);
  for (const name of readdirSync('dist/holm/web/assets')) {
    expect(name).toMatch(/^[\w.-]+\.(?:css|js|woff2?|ttf|svg)$/);
    if (name.endsWith('.js')) {
      const forbidden = /DILLINGER_API_KEY|GITHUB_CLIENT_SECRET|HOLM_TEST_SECRET_CANARY|\/api\/upload\/image/;
      expect(forbidden.test(readFileSync(`dist/holm/web/assets/${name}`, 'utf8')), `Unexpected server reference in ${name}`).toBe(false);
    }
  }
  expect((await request.get('/missing')).status()).toBe(404);
});

test('manual save works offline with autosave off and preserves preferences', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await page.locator('#auto-save').click();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByTestId('preview-pane').getByRole('heading', { name: 'Welcome to Dillinger' }).waitFor();
  await context.setOffline(true);
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('**Offline edit**');
  const renderedEdit = page.getByTestId('preview-pane').locator('strong').filter({ hasText: 'Offline edit' });
  await expect(renderedEdit).toHaveText('Offline edit');
  await expect(page.getByText('Unsaved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save session' }).click();
  await expect(page.getByRole('status', { name: 'Notifications' }).getByText('Documents saved', { exact: true })).toBeVisible();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('files')!)[0].body)).toBe('**Offline edit**');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('currentDocument')!).body)).toBe('**Offline edit**');
  await context.setOffline(false);
  await page.reload();
  await expect(renderedEdit).toHaveText('Offline edit');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('profileV3')!).enableAutoSave)).toBe(false);
});

test('edits real Monaco, previews, autosaves, selects and deletes across reloads', async ({ page, context }) => {
  const unexpected: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route(/^https?:/, route => {
    const url = new URL(route.request().url());
    const req = route.request();
    if (url.href === 'http://127.0.0.1:4173/api/session' && req.method() === 'GET' && !req.postData()) {
      return route.fulfill({json:{signedIn:false}});
    }
    if (url.origin !== 'http://127.0.0.1:4173' || url.pathname.startsWith('/api/')) {
      unexpected.push(url.origin + url.pathname); return route.abort();
    }
    return route.continue();
  });
  await page.goto('/');
  const preview = page.getByTestId('preview-pane');
  await expect(preview.getByRole('heading', { name: 'Welcome to Dillinger' })).toBeVisible();
  await page.getByRole('button', { name: 'New document' }).click();
  await page.getByRole('button', { name: 'Edit title' }).click();
  await page.getByLabel('Document title', { exact: true }).fill('Draft two');
  await page.getByLabel('Document title', { exact: true }).press('Enter');
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('# Static draft');
  await expect(preview.getByRole('heading', { name: 'Static draft', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('currentDocument')!).body)).toBe('# Static draft');
  await page.reload();
  await expect(preview.getByRole('heading', { name: 'Static draft' })).toBeVisible();
  await page.getByRole('button', { name: 'Toggle sidebar' }).click();
  await page.getByRole('button', { name: 'Untitled Document.md' }).click();
  await expect(preview.getByRole('heading', { name: 'Welcome to Dillinger' })).toBeVisible();
  await page.getByRole('button', { name: 'Draft two' }).click();
  await page.getByRole('button', { name: 'Delete document' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  // The UI switches documents before the Web Lock grants the durable delete.
  await expect(preview.getByRole('heading', { name: 'Welcome to Dillinger' })).toBeVisible();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(preview.getByRole('heading', { name: 'Welcome to Dillinger' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('files')!).length)).toBe(1);
  expect(errors).toEqual([]);
  expect(unexpected).toEqual([]);
});

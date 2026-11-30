import { expect, test } from '@playwright/test';

test('account navigation stays in the editor tab, warns for unsaved changes, and can return to a saved draft', async ({ page, context, baseURL }) => {
  // Auth is node-owned. Only stand in for its account page and fixed return link.
  const accountURL = new URL('/auth/account?redirect=/', baseURL).href;
  await context.route(accountURL, route => route.fulfill({ contentType: 'text/html', body: '<a href="/">Back to Dillinger</a>' }));
  await page.route('**/api/session', route => route.fulfill({json:{signedIn:false}}));
  await page.goto('/');
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.locator('#auto-save').click();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('Only in this editor tab');
  const avatar = page.getByRole('button', { name: 'Holm account (signed out)' });
  const signIn = page.getByRole('link', { name: 'Sign in', exact: true });
  const preview = page.getByTestId('preview-pane');
  await avatar.click();
  await expect(signIn).toBeVisible(); await expect(page).toHaveURL(new URL('/', baseURL).href);
  await expect(page.getByRole('button', {name:'Sign out', exact:true})).toHaveCount(0);
  await page.keyboard.press('Escape'); await expect(avatar).toBeFocused(); await expect(signIn).toBeHidden();
  await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await expect(signIn).toBeFocused();
  await Promise.all([
    page.waitForEvent('dialog').then(async dialog => {
      expect(dialog.type()).toBe('beforeunload');
      await dialog.dismiss(); // Stay in the editor without implicitly saving.
    }),
    page.keyboard.press('Enter'),
  ]);
  await expect(page).toHaveURL(new URL('/', baseURL).href);
  await expect(preview).toHaveText('Only in this editor tab');
  await expect(page.getByText('Unsaved', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('files'))).toBeNull();

  await page.getByRole('button', { name: 'Save Session', exact: true }).click();
  await expect(page.getByText('Documents saved', { exact: true })).toBeVisible();
  await expect(signIn).toBeHidden(); // Save Session dismissed the popup from outside.
  await avatar.click();
  const request = page.waitForRequest(accountURL);
  await signIn.click();
  await expect(page).toHaveURL(accountURL);
  expect(context.pages()).toHaveLength(1);
  const navigation = await request;
  expect(navigation.method()).toBe('GET'); expect(navigation.postData()).toBeNull();
  await page.getByRole('link', { name:'Back to Dillinger' }).click();
  await expect(preview).toHaveText('Only in this editor tab');
});

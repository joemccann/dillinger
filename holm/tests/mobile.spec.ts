import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
test('touch layout, editor input, settings focus and keyboard shortcuts', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', {name:'Toggle sidebar'});
  await expect(page.getByRole('complementary', {name:'Documents'})).toBeVisible();
  await page.getByRole('button',{name:'Close documents'}).tap();
  await expect(toggle).toBeFocused();
  await toggle.tap(); await expect(page.getByRole('complementary', {name:'Documents'})).toBeVisible();
  await page.getByRole('button',{name:'Close documents'}).tap();
  await expect(toggle).toBeFocused();
  await page.locator('.monaco-editor .view-lines').tap();
  await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText('# Touch draft');
  await expect(page.getByTestId('preview-pane')).toBeHidden(); // upstream uses an editor-only pane below sm
  await expect(page.getByTestId('preview-pane')).toHaveText('Touch draft');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const settings = page.getByRole('button',{name:'Open settings',exact:true});
  await settings.tap(); const close = page.getByRole('button',{name:'Close settings'});
  await expect(close).toBeFocused(); await page.keyboard.press('Shift+Tab');
  await expect(page.getByLabel('Keybindings')).toBeFocused(); await page.keyboard.press('Tab'); await expect(close).toBeFocused();
  await page.keyboard.press('Escape'); await expect(settings).toBeFocused();
  await page.keyboard.press('?'); await expect(page.getByRole('dialog',{name:'Keyboard Shortcuts'})).toBeVisible();
  await page.keyboard.press('Escape'); await expect(settings).toBeFocused();
  await page.keyboard.press('Control+Shift+z'); await expect(page.getByRole('button',{name:'Exit zen mode'})).toBeVisible();
  await page.keyboard.press('Escape'); await expect(settings).toBeVisible();
});

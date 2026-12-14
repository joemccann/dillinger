import { expect, test } from '@playwright/test';

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`Settings drawer opens and closes from the right (${motion})`, async ({page}) => {
    await page.emulateMedia({reducedMotion:motion});
    await page.goto('/');
    const gear = page.getByRole('button', {name:'Open settings'});
    const overlay = page.locator('[aria-labelledby="settings-title"]');
    const sheet = overlay.locator(':scope > div').last();
    await expect(overlay).toHaveJSProperty('inert', true);
    await expect(page.getByRole('dialog', {name:'Settings'})).toHaveCount(0);
    const offset = () => sheet.evaluate(el => Math.round(el.getBoundingClientRect().right - innerWidth));
    await expect.poll(offset).toBe(320);
    await sheet.evaluate(el => {
      el.addEventListener('transitionend', event => {
        if (event instanceof TransitionEvent && event.target === el && event.propertyName === 'transform') {
          el.dataset.slides = String(Number(el.dataset.slides ?? 0) + 1);
        }
      });
    });
    await gear.click();
    await expect(page.getByRole('button', {name:'Close settings'})).toBeFocused();
    await expect.poll(offset).toBe(0);
    if (motion === 'reduce') await expect(sheet).toHaveCSS('transition-property', 'none');
    else await expect(sheet).toHaveAttribute('data-slides', '1');
    await page.keyboard.press('Escape');
    await expect(gear).toBeFocused();
    await expect(overlay).toHaveJSProperty('inert', true);
    await expect.poll(offset).toBe(320);
    if (motion === 'no-preference') await expect(sheet).toHaveAttribute('data-slides', '2');
    else await expect(sheet).not.toHaveAttribute('data-slides', /./);
  });
}

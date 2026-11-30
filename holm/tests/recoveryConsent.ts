import { expect, type Page } from '@playwright/test';

/** Consent stays under Settings, never on the writing canvas. */
export async function recoveryConsent(page: Page, action: 'enable' | 'disable' | 'check off' = 'enable') {
  await page.getByRole('button', { name: 'Open settings' }).click();
  const checkbox = page.getByRole('checkbox', { name: /Keep recovery drafts/ });
  if (action === 'check off') await expect(checkbox).not.toBeChecked();
  else await checkbox.setChecked(action === 'enable');
  await page.getByRole('button', { name: 'Close settings' }).click();
}

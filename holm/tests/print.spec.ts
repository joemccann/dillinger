import { expect, test } from '@playwright/test';

test('prints the selected formatted document offline, even with the preview hidden', async ({page, context}) => {
  await page.goto('/');
  await expect(page.getByTestId('preview-pane').getByRole('heading', {name:'Welcome to Dillinger'})).toBeVisible();
  const markdown = '# Field notes\n\n| Item | Count |\n| --- | --- |\n| Apples | 3 |\n\n$E=mc^2$\n\n<script type="application/json">omitted</script>\n\n' + ('A paragraph for pagination.\n\n').repeat(100);
  await page.getByTestId('document-import-input').setInputFiles({name:'Field notes.md', mimeType:'text/markdown', buffer:Buffer.from(markdown)});
  await expect(page.getByTestId('preview-pane').getByRole('heading', {name:'Field notes'})).toBeVisible();
  await page.getByRole('button', {name:'Hide preview'}).click();
  await context.setOffline(true);
  // The native file picker isn't automatable. Intercept only print(), keeping
  // the real popup, renderer, sanitizer, and print stylesheet under test.
  await page.evaluate(() => {
    const open = window.open.bind(window);
    window.open = (...args) => {
      const popup = open(...args);
      if (popup) popup.print = () => { popup.document.documentElement.dataset.printRequested = 'true'; };
      return popup;
    };
  });
  await page.getByRole('button', {name:'Export document'}).click();
  const opened = context.waitForEvent('page');
  await page.getByRole('menuitem', {name:'Print / Save as PDF'}).click();
  const preview = await opened;
  await expect(preview.locator('html')).toHaveAttribute('data-print-requested', 'true');
  await expect(preview).toHaveTitle('Field_notes');
  await expect(preview.getByRole('heading', {name:'Field notes'})).toBeVisible();
  await expect(preview.getByRole('cell', {name:'Apples'})).toBeVisible();
  await expect(preview.locator('math')).toHaveCount(1);
  await expect(preview.locator('nav, script, .monaco-editor, #home-content')).toHaveCount(0);
  expect(await preview.evaluate(() => window.opener === null)).toBe(true);
  // Generate PDF bytes from the exact prepared markup without opening an OS dialog.
  const proof = await context.newPage();
  await proof.setContent(await preview.content());
  const bytes = await proof.pdf({preferCSSPageSize:true, printBackground:true});
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect((bytes.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  await proof.close();
  await preview.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect.poll(() => preview.isClosed()).toBe(true);
  await expect(page.getByText('Exported as PDF', {exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Show preview'})).toBeVisible();
});

test('blocked print window leaves the draft in place and explains how to retry', async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => { window.open = () => null; });
  await page.getByRole('button', {name:'Export document'}).click();
  await page.getByRole('menuitem', {name:'Print / Save as PDF'}).click();
  await expect(page.getByRole('status',{name:'Notifications'})).toContainText('Allow pop-ups');
  await expect(page.getByTestId('preview-pane').getByRole('heading', {name:'Welcome to Dillinger'})).toBeVisible();
});

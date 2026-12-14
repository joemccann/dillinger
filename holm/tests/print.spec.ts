import { expect, test } from '@playwright/test';

test('export menu lists file formats only', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'Export document'}).click();
  await expect(page.getByRole('menu', {name:'Export formats'}).getByRole('menuitem')).toHaveText(['Markdown','HTML','Styled HTML','PDF']);
});

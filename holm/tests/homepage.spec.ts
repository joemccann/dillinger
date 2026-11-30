import { expect, test } from '@playwright/test';

const routes = [
  ['Full feature list', '/features/', 'Features'], ['Markdown guide', '/guide/', 'Markdown Guide'],
  ['Compare alternatives', '/compare/', 'Compare Markdown Editors'], ['Integrations', '/integrations/', 'Integrations'],
  ['Markdown for AI', '/ai/', 'Every LLM speaks markdown.'],
] as const;

for (const width of [1440, 390]) {
  test(`homepage follows the full-height editor at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('editor-pane')).toBeVisible();
    const article = page.getByRole('region', { name: 'Online Markdown Editor with Live Preview' });
    expect(await article.evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY))).toBe(844);
    const headings = article.getByRole('heading', { level: 3 });
    await expect(headings).toHaveCount(8);
    await expect(article.locator('dt')).toHaveCount(8);
    await expect(article.locator('dd')).toHaveCount(8);
    const structured = JSON.parse(await article.locator('script[type="application/ld+json"]').innerText());
    expect(structured.mainEntity.map((entry: {name: string}) => entry.name)).toEqual(await article.locator('dt').allTextContents());
    const [first, second] = await Promise.all([headings.nth(0).boundingBox(), headings.nth(1).boundingBox()]);
    expect(first!.y === second!.y).toBe(width >= 640);
    const faq = article.getByRole('heading', { name: 'Frequently asked questions' });
    await faq.scrollIntoViewIfNeeded(); await expect(faq).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await article.getByRole('link', {name:'Full feature list'}).click();
    await expect(page).toHaveURL(/\/features\/$/);
    await expect(page.getByRole('heading', {name:'Features',exact:true})).toBeVisible();
  });
}

test('all five articles, comparisons and editor return links work without JavaScript', async ({browser, baseURL}) => {
  const ctx = await browser.newContext({ javaScriptEnabled:false, baseURL });
  try {
    const p = await ctx.newPage();
    for (const [label, path, heading] of routes) {
      await p.goto('/');
      const link = p.locator('#home-content').getByRole('link', {name:label, exact:true});
      await expect(link).toHaveAttribute('href', path); await link.click();
      await expect(p.getByRole('heading', {level:1})).toContainText(heading);
      await expect(p.locator('script')).toHaveCount(0);
      await p.reload(); await expect(p.getByRole('heading', {level:1})).toContainText(heading);
      await p.getByRole('navigation', {name:'Site navigation'}).getByRole('link', {name:'Open Editor'}).click();
      await expect(p.locator('#dillinger-home-heading')).toBeVisible();
    }
    await p.goto('/compare/');
    const links = await p.locator('article a[href^="/compare/"]').evaluateAll(items => items.map(a => (a as HTMLAnchorElement).href));
    expect(links).toHaveLength(5);
    for (const href of links) {
      const response = await p.goto(href); expect(response?.status()).toBe(200);
      await expect(p.locator('main table')).toBeVisible();
      await p.getByRole('navigation', {name:'Site navigation'}).getByRole('link', {name:'Compare',exact:true}).click();
      await expect(p.getByRole('heading', {name:'Compare Markdown Editors'})).toBeVisible();
    }
  } finally { await ctx.close(); }
});

test('zen hides the article and a dirty draft retains its normal navigation warning', async ({page}) => {
  await page.goto('/'); await page.getByRole('button', {name:'Enter zen mode'}).click();
  await expect(page.locator('#home-content')).toBeHidden();
  await page.getByRole('button', {name:'Exit zen mode'}).click();
  await expect(page.locator('#home-content')).toBeVisible();
  await page.locator('.monaco-editor .view-lines').click(); await page.keyboard.insertText('Unsaved navigation test');
  expect(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', {cancelable:true})))).toBe(true);
});

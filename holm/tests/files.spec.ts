import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS9sAAAAASUVORK5CYII=';

async function download(page: Page, format: string) {
  await page.getByRole('button', { name: 'Export document' }).click();
  const saving = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: format, exact: true }).click();
  const file = await saving;
  return { filename: file.suggestedFilename(), body: await readFile((await file.path())!, 'utf8') };
}

test('picker and export menu round-trip Markdown and create portable plain/styled HTML without an API', async ({page, context}) => {
  const api: string[] = [];
  await page.route('**/api/**', route => {
    const req = route.request();
    if (new URL(req.url()).pathname === '/api/session' && req.method() === 'GET' && !req.postData()) return route.fulfill({json:{signedIn:false}});
    api.push(req.url()); return route.abort();
  });
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Welcome to Dillinger'})).toBeVisible();
  await context.setOffline(true);
  const body = '# Café ☕\n\n**Strong** <script type="application/json">ignored</script>\n';
  await page.getByTestId('document-import-input').setInputFiles({name:'Meeting notes.md', mimeType:'text/markdown', buffer:Buffer.from(body)});
  await expect(page.getByTestId('preview-pane').getByRole('heading', {name:'Café ☕'})).toBeVisible();
  expect(await download(page, 'Markdown')).toEqual({filename:'Meeting_notes.md', body});
  await page.getByRole('button', {name:'Edit title'}).click();
  await page.getByLabel('Document title', {exact:true}).fill('Notes <draft>');
  await page.getByLabel('Document title', {exact:true}).press('Enter');
  for (const format of ['HTML', 'Styled HTML']) {
    const file = await download(page, format);
    expect(file.filename).toBe('Notes__draft_.html');
    const parsed = await page.evaluate(html => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return {title: doc.title, text: doc.querySelector('strong')?.textContent, script: !!doc.querySelector('script'), style: doc.querySelector('style')?.textContent ?? ''};
    }, file.body);
    expect(parsed).toMatchObject({title:'Notes <draft>', text:'Strong', script:false});
    if (format === 'HTML') expect(parsed.style).toBe(''); else expect(parsed.style).toContain('Georgia');
    expect(file.body).not.toContain('@import');
  }
  expect(api).toEqual([]);
});

test('drop overlay and HTML conversion preserve headings, strike and fenced code; errors leave the selection alone', async ({page}) => {
  await page.goto('/');
  const transfer = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['<h1>Release notes</h1><p><del>Old</del></p><pre><code>hello</code></pre>'], 'release.html', {type:'text/html'}));
    return dt;
  });
  const main = page.getByRole('main');
  await main.dispatchEvent('dragenter', {dataTransfer:transfer});
  await expect(page.getByText('Drop your file here')).toBeVisible();
  await main.dispatchEvent('drop', {dataTransfer:transfer});
  await expect(page.getByText('Drop your file here')).toHaveCount(0);
  const preview = page.getByTestId('preview-pane');
  await expect(preview.getByRole('heading',{name:'Release notes'})).toBeVisible();
  const exported = await download(page, 'Markdown');
  expect(exported.body).toContain('~~Old~~'); expect(exported.body).toMatch(/```\nhello\n```/);
  await page.getByTestId('document-import-input').setInputFiles({name:'empty.htm', mimeType:'text/html', buffer:Buffer.alloc(0)});
  await expect(page.getByText('HTML content is required')).toBeVisible();
  await expect(preview.getByRole('heading',{name:'Release notes'})).toBeVisible();
});

test('image picker and clipboard insert local raster data; a mislabeled file cannot replace the document', async ({page}) => {
  await page.goto('/');
  const preview = page.getByTestId('preview-pane');
  await expect(preview.getByRole('heading',{name:'Welcome to Dillinger'})).toBeVisible();
  const input = page.getByTestId('image-import-input');
  await input.setInputFiles({name:'wrong.png', mimeType:'image/png', buffer:Buffer.from('not an image')});
  await expect(page.getByText('Image contents do not match the selected file type')).toBeVisible();
  await input.setInputFiles({name:'pixel.png', mimeType:'image/png', buffer:Buffer.from(png,'base64')});
  await expect(preview.getByRole('img',{name:'pixel',exact:true})).toHaveAttribute('src', `data:image/png;base64,${png}`);
  await page.locator('.monaco-editor').evaluate((el, bytes) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], 'pasted.png', {type:'image/png'}));
    el.dispatchEvent(new ClipboardEvent('paste', {bubbles:true, cancelable:true, clipboardData:dt}));
  }, png);
  await expect(preview.getByRole('img',{name:'pasted',exact:true})).toHaveCount(1);
});

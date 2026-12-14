import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('PDF saves the selected document as a multipage PDF without a popup or upload',async({page,context},info)=>{
  const requests:string[]=[];
  page.on('request',r=>{if(r.method()!=='GET'||new URL(r.url()).origin==='https://example.invalid')requests.push(r.url());});
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7xkAAAAASUVORK5CYII=';
  const markdown='# Research notes\n\nA **selectable** café.\n\n| Sample | Count |\n| --- | --- |\n| Apples | 7 |\n\n```js\nconst sample = 42;\n```\n\n$E=mc^2$\n\n![Embedded]('+png+')\n\n'+('A paragraph to test pagination.\n\n').repeat(100)+'Final observation.';
  await page.goto('/');await expect(page.locator('.monaco-editor')).toBeVisible();
  await page.getByTestId('document-import-input').setInputFiles({name:'Research notes.md',mimeType:'text/markdown',buffer:Buffer.from(markdown)});
  await expect(page.getByTestId('preview-pane').getByRole('heading',{name:'Research notes'})).toBeVisible();
  await page.getByRole('button',{name:'Hide preview'}).click();
  await page.getByRole('button',{name:'Export document'}).click();const pending=page.waitForEvent('download');
  await page.getByRole('menuitem',{name:'PDF',exact:true}).click();const download=await pending;
  expect(download.suggestedFilename()).toBe('Research_notes.pdf');const path=info.outputPath('research-notes.pdf');await download.saveAs(path);
  const bytes=(await readFile(path)).toString('latin1');expect(bytes.startsWith('%PDF-')).toBe(true);expect(bytes.trimEnd().endsWith('%%EOF')).toBe(true);
  expect((bytes.match(/\/Type \/Page\b/g)??[]).length).toBeGreaterThan(1);expect(bytes).toContain('/Subtype /Image');
  expect(context.pages()).toHaveLength(1);expect(requests).toEqual([]);
});

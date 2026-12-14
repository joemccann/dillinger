import {test,expect} from '@playwright/test';

for (const width of [390,1280]) test(`centered opening screen (${width}px)`,async({page},info)=>{
  await page.setViewportSize({width,height:800});
  await page.emulateMedia({reducedMotion:width===390?'reduce':'no-preference'});
  let release!:()=>void; const held=new Promise<void>(r=>{release=r;});
  await page.route('**/api/session',async route=>{await held; await route.fulfill({json:{signedIn:false}});});
  await page.goto('/');
  const loader=page.getByRole('status').filter({hasText:'Opening Dillinger…'});
  await expect(loader).toBeVisible();
  const box=await loader.boundingBox();expect(Math.abs(box!.x+box!.width/2-width/2)).toBeLessThan(2);expect(Math.abs(box!.y+box!.height/2-400)).toBeLessThan(2);
  if(width===390) await expect(loader.locator('.editor-loading-mark')).toHaveCSS('animation-name','none');
  await page.screenshot({path:info.outputPath(`loader-${width}.png`)});
  release(); await expect(page.locator('.monaco-editor')).toBeVisible(); await expect(loader).toHaveCount(0);
});

test('rechecking hides private text, offers retry only on failure, restores editor on success',async({page})=>{
  let hold=false, fail=false, release!:()=>void; const held=new Promise<void>(r=>{release=r;});
  await page.route('**/api/session',async r=>{if(hold)await held;await r.fulfill(fail?{status:503}:{json:{memberId:'A',signedIn:true}});});
  await page.route('**/api/workspace',r=>r.fulfill({json:{revision:1,documents:[{id:'doc',title:'Note',body:'Private note',createdAt:'2026-01-01'}]}}));
  await page.goto('/');const preview=page.getByTestId('preview-pane');await expect(preview).toBeVisible();
  hold=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(preview).toBeHidden();await expect(page.getByText('Checking your session…')).toBeVisible();const retry=page.getByRole('button',{name:'Retry connection'});await expect(retry).toHaveCount(0);
  fail=true;release();await expect(retry).toBeVisible();await expect(preview).toBeHidden();fail=false;await retry.click();await expect(preview).toBeVisible();await expect(preview).toHaveText('Private note');
});

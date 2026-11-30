import { chromium, expect, test, type Page } from '@playwright/test';
import { recoveryConsent } from './recoveryConsent';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const docs = ['One', 'Two'].map(id => ({ id, title: id, body: `Committed ${id}`, createdAt: '2026-01-01' }));
const scratch = 'Synthetic unsaved text 📝';
async function seed(page: Page, auto = false) {
  await page.goto('/404.html');
  await page.evaluate(({docs, auto}) => {
    localStorage.files = JSON.stringify(docs);
    localStorage.currentDocument = JSON.stringify(docs[0]);
    localStorage.profileV3 = JSON.stringify({enableAutoSave:auto});
  }, {docs,auto});
  await page.goto('/');
  await expect(page.getByTestId('preview-pane')).toContainText('Committed One');
}
async function disk(page: Page) {
  return page.evaluate(() => ({files:localStorage.getItem('files'), current:localStorage.getItem('currentDocument'), profile:localStorage.getItem('profileV3')}));
}
async function expectOriginal(page: Page) {
  const raw = await disk(page);
  expect(raw.files).toBe(JSON.stringify(docs)); expect(raw.current).toBe(JSON.stringify(docs[0]));
}
async function drafts(page: Page): Promise<string[]> {
  return page.evaluate(() => new Promise((resolve,reject) => {
    const req=indexedDB.open('dillinger-holm-drafts',1); req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result;const rows=db.transaction('drafts').objectStore('drafts').getAll();rows.onsuccess=()=>resolve(rows.result.map(r=>r.body));rows.onerror=()=>reject(rows.error);db.close();};
  }));
}
async function edit(page: Page, body = scratch) {
  await page.locator('.monaco-editor .view-lines').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(body);
  await expect(page.getByTestId('preview-pane')).toHaveText(body);
}
async function setting(page: Page, id: string) {
  await page.getByRole('button',{name:'Open settings',exact:true}).click(); await page.locator(`#${id}`).click();
  await page.getByRole('button',{name:'Close settings'}).click();
}
async function lock(holder: Page) {
  await holder.goto('/404.html');
  await holder.evaluate(() => new Promise<void>(ok => { void navigator.locks.request('dillinger.local-session', () => {ok();return new Promise(()=>{});}); }));
}

test('D1: preference and layout changes do not retain manual-only edits after a browser restart', async ({baseURL}, testInfo) => {
  const dir=await mkdtemp(join(tmpdir(),'dillinger-private-profile-'));
  const launch=()=>chromium.launchPersistentContext(dir,{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,baseURL});
  let context=await launch();
  try {
    const p=await context.newPage(); await seed(p,true); await setting(p,'auto-save'); await edit(p);
    await recoveryConsent(p, 'check off');
    await p.waitForTimeout(2200); await expectOriginal(p); expect(await drafts(p)).toEqual([]);
    const before = await disk(p);
    await setting(p,'word-count'); await setting(p,'night-mode');
    const sidebar = p.getByRole('button',{name:'Toggle sidebar'});
    await sidebar.click(); await sidebar.click();
    await p.getByRole('button',{name:'Enter zen mode',exact:true}).click(); await p.keyboard.press('Escape');
    await expect.poll(async()=>JSON.parse((await disk(p)).profile!).enableNightMode).toBe(true);
    const after = await disk(p);
    await testInfo.attach('manual-mode-storage', {contentType:'application/json', body:JSON.stringify({before,after,journal:await drafts(p)},null,2)});
    await expectOriginal(p); expect(JSON.parse(after.profile!)).toMatchObject({enableAutoSave:false,enableWordsCount:false,enableNightMode:true});
    await expect(p.getByText('Unsaved',{exact:true})).toBeVisible(); expect(await drafts(p)).toEqual([]);
    await context.close(); context=await launch(); const reopened=await context.newPage(); await reopened.goto('/');
    await expect(reopened.getByTestId('preview-pane')).toHaveText('Committed One'); await expectOriginal(reopened); expect(await drafts(reopened)).toEqual([]);
  } finally { await context.close(); await rm(dir,{recursive:true,force:true}); }
});

test('first-visit preferences do not initialize either document key',async({page})=>{
  await page.goto('/'); await expect(page.getByTestId('preview-pane').locator('h1')).toBeVisible();
  await setting(page,'auto-save'); await edit(page); await setting(page,'word-count');
  await expect.poll(async()=>JSON.parse((await disk(page)).profile!).enableWordsCount).toBe(false);
  const raw=await disk(page); expect(raw.files).toBeNull(); expect(raw.current).toBeNull();
  expect(JSON.parse(raw.profile!).enableAutoSave).toBe(false); expect(await drafts(page)).toEqual([]);
});

test('opt-in checkpoint survives a preference save; explicit manual save commits and cleans it',async({page})=>{
  await seed(page); await recoveryConsent(page); await edit(page);
  await expect.poll(()=>drafts(page)).toEqual([scratch]); await setting(page,'word-count');
  await expect.poll(async()=>JSON.parse((await disk(page)).profile!).enableWordsCount).toBe(false);
  await expectOriginal(page); expect(await drafts(page)).toEqual([scratch]);
  await page.reload(); await expect(page.getByTestId('preview-pane')).toHaveText('Committed One');
  await expect(page.getByRole('button',{name:/Save recovery copy/})).toBeVisible();
  await edit(page,'Manual second draft'); await page.getByRole('button',{name:'Toggle sidebar'}).click(); await page.getByRole('button',{name:'Save session'}).click();
  await expect.poll(async()=>JSON.parse((await disk(page)).current!).body).toBe('Manual second draft');
  expect(JSON.parse((await disk(page)).files!)[1]).toEqual(docs[1]);
  // This is a different writer. Only an explicit recovery copy save may clear the old writer's row.
  expect(await drafts(page)).toEqual([scratch]); await page.getByRole('button',{name:/Save recovery copy/}).click(); await expect.poll(()=>drafts(page)).toEqual([]);
});

test('enabled autosave retains its debounce across a preference write',async({page})=>{
  await seed(page,true); await page.clock.install(); await page.clock.pauseAt(new Date(Date.now()+1000));
  await edit(page); await setting(page,'word-count'); await expect.poll(async()=>JSON.parse((await disk(page)).profile!).enableWordsCount).toBe(false);
  await expectOriginal(page); await page.clock.fastForward(2100);
  await expect.poll(async()=>JSON.parse((await disk(page)).current!).body).toBe(scratch); await expect.poll(()=>drafts(page)).toEqual([]);
});

test('turning autosave off before debounce cancels it, including after re-enable',async({page})=>{
  await seed(page,true); await edit(page); await setting(page,'auto-save'); await edit(page,'Manual after cancellation');
  await page.waitForTimeout(2300); await expectOriginal(page); expect(await drafts(page)).not.toContain('Manual after cancellation');
  await setting(page,'auto-save');
  await page.evaluate(() => {Object.defineProperty(document,'hidden',{value:true});document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForTimeout(2200); await expectOriginal(page);
});

test('revoked lock-queued autosave cannot commit even after off/on',async({page,context})=>{
  await seed(page,true); const holder=await context.newPage(); await lock(holder); await edit(page);
  await expect.poll(()=>holder.evaluate(async()=>(await navigator.locks.query()).pending?.filter(l=>l.name==='dillinger.local-session').length)).toBe(1);
  await setting(page,'auto-save'); await edit(page,'Different private body'); await setting(page,'auto-save');
  await holder.close(); await expect.poll(async()=>JSON.parse((await disk(page)).profile!).tabSize).toBe(4);
  await expectOriginal(page); expect(await drafts(page)).not.toContain('Different private body');
});

test('profileV3 failure and Retry preferences cannot commit text or consume a draft', async ({page}) => {
  await seed(page); await edit(page); const original = await disk(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v) {
      if (k === 'profileV3' && !sessionStorage.allow) throw new DOMException('full','QuotaExceededError');
      return write.call(this,k,v);
    };
  });
  await setting(page,'word-count'); await expect(page.getByRole('alert',{name:'Preference storage'})).toContainText('space');
  expect(await disk(page)).toEqual(original); expect(await drafts(page)).toEqual([]);
  await page.evaluate(()=>{sessionStorage.allow='yes';}); await page.getByRole('button',{name:'Retry preferences'}).click();
  await expect.poll(async()=>JSON.parse((await disk(page)).profile!).enableWordsCount).toBe(false);
  await expectOriginal(page); await expect(page.getByText('Unsaved',{exact:true})).toBeVisible(); expect(await drafts(page)).toEqual([]);
});

test('switching, renaming and creating do not promote another manual-only edit',async({page})=>{
  await seed(page); await edit(page);
  await page.getByRole('button',{name:'Toggle sidebar'}).click(); await page.getByRole('button',{name:'Two',exact:true}).click();
  await expect.poll(async()=>JSON.parse((await disk(page)).current!).id).toBe('Two'); expect((await disk(page)).files).toBe(JSON.stringify(docs));
  await page.getByRole('button',{name:'One',exact:true}).click(); await expect(page.getByTestId('preview-pane')).toHaveText(scratch);
  await page.getByRole('button',{name:'Edit title'}).click(); await page.getByLabel('Document title',{exact:true}).fill('Renamed'); await page.getByLabel('Document title',{exact:true}).press('Enter');
  await expect.poll(async()=>JSON.parse((await disk(page)).current!).title).toBe('Renamed');expect(JSON.parse((await disk(page)).current!).body).toBe('Committed One');
  await page.getByRole('button',{name:'New document'}).click(); await expect.poll(async()=>JSON.parse((await disk(page)).files!).length).toBe(3);
  const raw=await disk(page); expect(raw.files).not.toContain(scratch);expect(raw.current).not.toContain(scratch);expect(await drafts(page)).toEqual([]);
});

test('a failed, then revoked automatic save cannot be revived by Retry save',async({page})=>{
  await seed(page,true);
  await page.evaluate(() => {
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k==='files' && !sessionStorage.allow) throw new DOMException('full','QuotaExceededError');return write.call(this,k,v);};
  });
  await edit(page); await expect(page.getByRole('alert',{name:'Storage recovery'})).toContainText('space');
  await setting(page,'auto-save'); await edit(page,'Not included in failed save'); await page.evaluate(()=>{sessionStorage.allow='yes';});
  await page.getByRole('button',{name:'Retry save'}).click();
  await expect(page.getByRole('alert',{name:'Storage recovery'})).toContainText('no longer matches');
  await expectOriginal(page); expect(await drafts(page)).not.toContain('Not included in failed save');
});

test('locked comparison rejects a queued foreign document AND preference write without storage events',async({page,context})=>{
  await seed(page,true); const holder=await context.newPage(); await lock(holder);
  const other=await context.newPage(); await other.addInitScript(() => {
    window.addEventListener('storage',e=>e.stopImmediatePropagation(),true);
  });
  await other.goto('/'); await setting(page,'auto-save'); // first in the lock queue: opt out on disk
  await edit(other,'Stale auto snapshot');
  await expect.poll(()=>holder.evaluate(async()=>(await navigator.locks.query()).pending?.filter(l=>l.name==='dillinger.local-session').length)).toBe(2);
  await setting(other,'night-mode'); // queued behind the stale autosave
  await holder.close();
  await expect(other.getByRole('alert',{name:'Storage recovery'})).toContainText('another tab');
  await expectOriginal(page); const profile=JSON.parse((await disk(page)).profile!);
  expect(profile).toMatchObject({enableAutoSave:false,enableNightMode:false});
  expect(await drafts(other)).toEqual(['Stale auto snapshot']); // eligible journal, NOT a document commit
});

test('a stale tab cannot write preferences or bypass a delayed-save conflict',async({page,context})=>{
  await seed(page); const other=await context.newPage(); await other.goto('/'); await edit(other,'Other tab private');
  await edit(page,'Writer one'); await page.getByRole('button',{name:'Toggle sidebar'}).click(); await page.getByRole('button',{name:'Save session'}).click();
  await expect(other.getByRole('alert',{name:'Storage recovery'})).toContainText('another tab');const before=await disk(page);
  await setting(other,'word-count'); await other.getByRole('button',{name:'Toggle sidebar'}).click(); await other.getByRole('button',{name:'Save session'}).click();
  expect(await disk(other)).toEqual(before); expect(await drafts(other)).toEqual([]);
});

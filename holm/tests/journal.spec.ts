import { expect, test, type Page } from '@playwright/test';
import { recoveryConsent } from './recoveryConsent';

async function seed(page: Page, auto = true) {
  await page.goto('/404.html');
  await page.evaluate(auto => {
    const docs = ['One', 'Two'].map(id => ({id, title:id, body:`Committed ${id}`, createdAt:'2026-01-01'}));
    localStorage.files = JSON.stringify(docs); localStorage.currentDocument = JSON.stringify(docs[0]);
    localStorage.profileV3 = JSON.stringify({enableAutoSave:auto});
  }, auto);
  await page.goto('/');
}
async function edit(page: Page, text: string) {
  await page.locator('.monaco-editor .view-lines').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
  await expect(page.getByTestId('preview-pane')).toHaveText(text);
}
async function save(page: Page) {
  if (!await page.getByRole('button',{name:'Save session'}).isVisible()) await page.getByRole('button',{name:'Toggle sidebar'}).click();
  await page.getByRole('button',{name:'Save session'}).click();
}
async function rows(page: Page): Promise<{writer:string; id:string; body:string}[]> {
  return page.evaluate(async () => {
    const open = indexedDB.open('dillinger-holm-drafts', 1);
    return new Promise((ok, fail) => { open.onerror = () => fail(open.error); open.onsuccess = () => {
      const db = open.result, get = db.transaction('drafts').objectStore('drafts').getAll();
      get.onsuccess = () => ok(get.result); get.onerror = () => fail(get.error); db.close();
    }; });
  });
}
async function ready(page: Page) { await expect(page.getByText('Draft checkpointed on this device.', {exact:true})).toBeVisible(); }

test('renderer crash after checkpoint: offer recovery and save only as a new document', async ({page,context}) => {
  await seed(page);
  // Hold the real commit lock in another renderer. The journal must not depend on that lock.
  const holder = await context.newPage(); await holder.goto('/404.html');
  await holder.evaluate(() => new Promise<void>(ok => { void navigator.locks.request('dillinger.local-session', () => { ok(); return new Promise(() => {}); }); }));
  await edit(page, 'Checkpoint before renderer crash'); await ready(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.files)[0].body)).toBe('Committed One');
  const cdp = await context.newCDPSession(page), crashed = page.waitForEvent('crash');
  void cdp.send('Page.crash').catch(() => {}); await crashed; await holder.close();
  const reopened = await context.newPage(); await reopened.goto('/');
  await expect(reopened.getByTestId('preview-pane')).toHaveText('Committed One');
  await expect(reopened.getByRole('button',{name:/Save recovery copy/})).toBeVisible();
  expect(await reopened.evaluate(() => JSON.parse(localStorage.files).length)).toBe(2);
  await reopened.getByRole('button',{name:/Save recovery copy/}).click();
  await expect.poll(() => reopened.evaluate(() => JSON.parse(localStorage.files).map((d:{body:string}) => d.body))).toEqual(['Committed One','Committed Two','Checkpoint before renderer crash']);
  await expect.poll(() => rows(reopened)).toEqual([]);
});

test('Auto Save off: no checkpoints until explicit opt-in, which resets on reload', async ({page}) => {
  await seed(page,false); await edit(page,'Private scratch');
  await recoveryConsent(page, 'check off');
  expect(await rows(page)).toEqual([]); await recoveryConsent(page); await ready(page);
  expect((await rows(page))[0].body).toBe('Private scratch');
  await recoveryConsent(page, 'disable'); await edit(page,'Do not retain'); expect((await rows(page))[0].body).toBe('Private scratch');
  await save(page); await expect.poll(() => rows(page)).toEqual([]); await page.reload(); await recoveryConsent(page, 'check off');
});

test('failed localStorage commit and failed deletion retain the checkpoint; successful deletion clears it', async ({page}) => {
  await seed(page,false); await recoveryConsent(page); await edit(page,'Do not drop me'); await ready(page);
  await page.evaluate(() => { const write=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k==='files' && !sessionStorage.retry) throw new DOMException('full','QuotaExceededError'); return write.call(this,k,v);}; });
  await save(page); await expect(page.getByRole('alert',{name:'Storage recovery'})).toContainText('space');
  expect((await rows(page))[0].body).toBe('Do not drop me');
  await page.getByRole('button',{name:'Delete document'}).click(); await page.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();
  expect((await rows(page))[0].id).toBe('One'); await page.evaluate(()=>{sessionStorage.retry='1';});
  await page.getByRole('button',{name:'Retry save'}).click(); await expect.poll(() => rows(page)).toEqual([]);
  expect(await page.evaluate(()=>JSON.parse(localStorage.files).map((d:{id:string})=>d.id))).toEqual(['Two']);
});

test('IndexedDB quota failure is visible; previous checkpoint and committed body survive', async ({page}) => {
  await seed(page,false); await recoveryConsent(page); await edit(page,'Previous checkpoint'); await ready(page);
  await page.evaluate(()=>{IDBObjectStore.prototype.put = () => {throw new DOMException('full','QuotaExceededError');};});
  await edit(page,'Newer in memory'); await expect(page.getByRole('alert',{name:'Draft journal'})).toContainText('space');
  expect((await rows(page))[0].body).toBe('Previous checkpoint');
  expect(await page.evaluate(()=>JSON.parse(localStorage.files)[0].body)).toBe('Committed One');
  await save(page); await expect(page.getByText('Saved',{exact:true})).toBeVisible(); await expect.poll(()=>rows(page)).toEqual([]);
});

test('a blocked commit acknowledges only its captured generation', async ({page,context}) => {
  await seed(page,false);
  await recoveryConsent(page);
  await edit(page,'Ready to commit'); await ready(page);
  const holder=await context.newPage(); await holder.goto('/404.html');
  await holder.evaluate(() => new Promise<void>(ok => { void navigator.locks.request('dillinger.local-session', () => { ok(); return new Promise(() => {}); }); }));
  await save(page);
  await expect(page.getByText('Documents saved', {exact:true})).toHaveCount(0);
  await edit(page,'Edited while save was waiting'); await ready(page);
  await holder.close();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.files)[0].body)).toBe('Ready to commit');
  await expect(page.getByText('Unsaved',{exact:true})).toBeVisible();
  expect((await rows(page))[0].body).toBe('Edited while save was waiting');
  await expect(page.getByText('Documents saved', {exact:true})).toHaveCount(0);
  await save(page); await expect.poll(() => rows(page)).toEqual([]);
  await expect(page.getByText('Documents saved', {exact:true})).toBeVisible();
});

test('a transaction abort after put succeeds is not a checkpoint acknowledgement', async ({page}) => {
  await seed(page,false); await recoveryConsent(page);
  await edit(page,'Last durable version'); await ready(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, key) {
      const req = put.call(this,value,key); req.addEventListener('success', () => this.transaction.abort()); return req;
    };
  });
  await edit(page,'Aborted version'); await expect(page.getByRole('alert',{name:'Draft journal'})).toBeVisible();
  await expect(page.getByText('Draft checkpointed on this device.',{exact:true})).toHaveCount(0);
  expect((await rows(page))[0].body).toBe('Last durable version');
});

test('retrying a recovery copy does not remove a newer checkpoint from its original writer', async ({page,context}) => {
  await seed(page,false); await recoveryConsent(page);
  await edit(page,'First offer'); await ready(page);
  const restore = await context.newPage(); await restore.goto('/');
  await restore.evaluate(() => { const write=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==='files' && !sessionStorage.allow) throw new DOMException('full','QuotaExceededError'); return write.call(this,k,v); }; });
  await restore.getByRole('button',{name:/Save recovery copy/}).click();
  await expect(restore.getByRole('alert',{name:'Storage recovery'})).toContainText('space');
  expect((await rows(restore))[0].body).toBe('First offer');
  expect(await restore.evaluate(()=>JSON.parse(localStorage.files).length)).toBe(2);
  await edit(page,'Later from original writer'); await ready(page);
  await restore.evaluate(()=>{sessionStorage.allow='1';}); await restore.getByRole('button',{name:'Retry save'}).click();
  await expect(restore.getByText('Saved',{exact:true})).toBeVisible();
  expect(await restore.evaluate(()=>JSON.parse(localStorage.files).map((d:{body:string})=>d.body))).toEqual(['Committed One','Committed Two','First offer']);
  expect((await rows(restore)).map(r=>r.body)).toEqual(['Later from original writer']);
});

test('a denied IndexedDB open does not prevent a localStorage commit', async ({page}) => {
  await page.addInitScript(() => {IDBFactory.prototype.open = () => {throw new DOMException('blocked','SecurityError');};});
  await seed(page,false);
  await expect(page.getByRole('alert',{name:'Draft journal'})).toBeVisible();
  await edit(page,'Plain manual save'); await save(page);
  await expect(page.getByText('Saved',{exact:true})).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.files)[0].body)).toBe('Plain manual save');
});

test('independent tab checkpoints survive a stale writer and first-tab cleanup', async ({page,context}) => {
  await seed(page,false); const other=await context.newPage(); await other.goto('/');
  for(const [tab,text] of [[page,'First draft'],[other,'Other draft']] as const){await recoveryConsent(tab); await edit(tab,text); await ready(tab);}
  expect(new Set((await rows(page)).map(r=>r.writer)).size).toBe(2); await save(page); await save(other);
  await expect(other.getByRole('alert',{name:'Storage recovery'})).toContainText('another tab');
  await expect.poll(async()=>(await rows(page)).map(r=>r.body)).toEqual(['Other draft']);
  expect(await page.evaluate(()=>JSON.parse(localStorage.files)[0].body)).toBe('First draft');
});

import { expect, test, type BrowserContext } from '@playwright/test';
import handler from '../api/main.js';

// Only Holm's member DS is substituted. Requests exercise the packaged API contract.
function fixture() {
  type Row = {id:string; revision:number; documents:unknown[]};
  const rows = new Map<string,Row>();
  return async (request:Request, member:string|null) => {
    const tx = {findOne:()=>rows.get(member!) ?? null,
      insert:(_:string,row:Row)=>rows.set(member!,{...row,id:'row'}),
      update:(_:string,where:{id:string},op:{$set:Partial<Row>})=>{expect(where.id).toBe('row'); rows.set(member!,{...rows.get(member!)!,...op.$set});}};
    return handler.fetch(request,{holm:{auth:{getMember:()=>member && {id:member},getLogoutURL:()=>'/auth/logout'},app:{member:{ds:{...tx,transaction:(fn:(tx_:typeof tx)=>unknown)=>fn(tx)}}}}});
  };
}
const origin = 'http://127.0.0.1:4173';
test('workspace requires authenticated current member, same-origin JSON writes and bounded valid data',async()=>{
  const send=fixture(), docs=[{id:'one',title:'One',body:'private',createdAt:'2026-01-01'}];
  const req=(member:string|null,method:string,body?:unknown,opts:Record<string,string>={})=>send(new Request(origin+'/api/workspace',{method,headers:{Origin:origin,'Content-Type':'application/json','X-Dillinger-Member':member ?? '',...opts},body:JSON.stringify(body)}),member);
  expect((await req(null,'GET')).status).toBe(401);
  const input={revision:0,documents:docs};
  expect((await req('A','PUT',input,{Origin:'https://other.invalid'})).status).toBe(403);
  expect((await req('B','PUT',input,{'X-Dillinger-Member':'A'})).status).toBe(403);
  expect((await req('A','PUT',{...input,documents:[...docs,...docs]})).status).toBe(400);
  expect((await req('A','PUT',{...input,documents:[{...docs[0],body:'a'.repeat(524288)}]})).status).toBe(413);
  expect(await (await req('A','PUT',input)).json()).toEqual({revision:1});
  expect((await req('A','PUT',input)).status).toBe(409);
  expect(await (await req('B','GET')).json()).toEqual({revision:0,documents:[]});
});
test('save and reopen across browsers; stale device cannot overwrite; sign-out returns to untouched guest library',async({browser})=>{
  const send=fixture();
  async function device(context:BrowserContext, member:string|null) {
    await context.route('**/api/**',async route=>{
      const r=route.request(); const res=await send(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postData()}),member);
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
    });
    await context.route('**/auth/logout',r=>{member=null; return r.fulfill({json:{}});});
    const page=await context.newPage(); await page.goto(origin+'/404.html');
    await page.evaluate(()=>{localStorage.files=JSON.stringify([{id:'guest',title:'guest only',body:'guest only',createdAt:'2026-01-01'}]);});
    await page.goto(origin); await expect(page.locator('.monaco-editor')).toBeVisible(); return page;
  }
  const contexts=await Promise.all([browser.newContext(),browser.newContext(),browser.newContext()]);
  try {
    const first=await device(contexts[0],'A'), stale=await device(contexts[1],'A');
    const edit = async (p:typeof first,body:string) => {await p.locator('.monaco-editor .view-lines').click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.insertText(body);};
    await edit(first,'Account notebook'); await expect(first.getByText('Saved',{exact:true})).toBeVisible();
    await edit(stale,'other version'); await stale.getByRole('button',{name:'Save Session'}).click();
    await expect(stale.getByRole('alert').filter({hasText:'Another device'})).toBeVisible();
    stale.on('dialog',d=>d.accept()); await stale.reload(); await expect(stale.getByTestId('preview-pane')).toHaveText('Account notebook');
    expect(await first.evaluate(()=>localStorage.files)).not.toContain('Account notebook');
    expect(await first.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name))).not.toContain('dillinger-holm-drafts');
    const other=await device(contexts[2],'B'); await expect(other.getByTestId('preview-pane')).not.toContainText('Account notebook');
    await first.getByRole('button',{name:'Account (signed in)'}).click(); await first.getByRole('button',{name:'Sign out',exact:true}).click();
    await expect(first.getByTestId('preview-pane')).toHaveText('guest only');
  } finally { await Promise.all(contexts.map(c=>c.close())); }
});

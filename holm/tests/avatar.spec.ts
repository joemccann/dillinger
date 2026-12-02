import { expect, test } from '@playwright/test';
import handler from '../api/main.js';

const origin = 'http://127.0.0.1:4173';
const picture = `${origin}/_holm/members/test-member/avatar?v=fixture`;
const member = { id:'test-member', name:'Not requested', email:'private@example.invalid', picture };
const env = (who: object | null) => ({
  holm: { auth: { getMember: () => who, getLogoutURL: () => '/auth/logout' }, web: { fetch: () => new Response('delegated') } },
});

test('session handler projects only current identity state, refuses writes and preserves static routing', async () => {
  const get = new Request(origin + '/api/session');
  for (const who of [null, member]) {
    const res = await handler.fetch(get, env(who));
    expect(res.status).toBe(200); expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(res.headers.get('Vary')).toContain('Cookie');
    expect(await res.json()).toEqual(who ? {signedIn:true, memberId:member.id, picture, logoutURL:'/auth/logout'} : {signedIn:false});
  }
  const post = await handler.fetch(new Request(get.url, {method:'POST'}), env(null));
  expect(post.status).toBe(405); expect(post.headers.get('Allow')).toBe('GET');
  expect((await handler.fetch(new Request(origin+'/api/missing'), env(null))).status).toBe(404);
  expect(await (await handler.fetch(new Request(origin+'/guide/'), env(null))).text()).toBe('delegated');
});

test('member sees a real Holm image and check; stale status is cleared on sign-out and API failure', async ({page}) => {
  let who: object | null = member;
  let unavailable = false;
  await page.route('**/api/session', async route => {
    const req = route.request(); expect(req.method()).toBe('GET'); expect(req.postData()).toBeNull();
    if (unavailable) return route.fulfill({status:503, body:'Unavailable'});
    const res = await handler.fetch(new Request(req.url()), env(who));
    return route.fulfill({status:res.status, headers:Object.fromEntries(res.headers), body:await res.text()});
  });
  await page.route('**/api/workspace', route => route.fulfill({json:{revision:0,documents:[]}}));
  await page.route(picture, route => route.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="8" fill="#649"/></svg>'}));
  await page.goto('/');
  const account = page.getByRole('button', {name:'Account (signed in)',exact:true});
  await expect(account.locator('img')).toHaveJSProperty('naturalWidth',16);
  await account.click();
  await expect(page.getByRole('link',{name:'Account',exact:true})).toHaveAttribute('href','/auth/account?redirect=/');
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
  await page.keyboard.press('Escape'); await expect(account).toBeFocused();
  await expect(account.locator('svg')).toHaveCount(1); // status check beside photo
  who = null;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true})));
  await expect(page.getByRole('button',{name:'Account (signed out)'})).toBeVisible();
  await expect(page.locator('.holm-account-link img')).toHaveCount(0);
  who = member; await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(account.locator('img')).toBeVisible();
  unavailable = true; await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('button',{name:'Account', exact:true})).toBeVisible();
  await expect(page.locator('.holm-account-link img')).toHaveCount(0);
});

test('broken picture and non-Holm picture keep a signed-in fallback, without external photo requests', async ({page}) => {
  let avatar = picture;
  const external: string[] = [];
  await page.route('https://photo.example.invalid/**', route=>{external.push(route.request().url()); return route.abort();});
  await page.route('**/api/session', route=>route.fulfill({json:{signedIn:true,picture:avatar}}));
  await page.route(picture, route=>route.fulfill({status:404, body:'missing'}));
  const imageRequest = page.waitForRequest(picture);
  await page.goto('/'); await imageRequest;
  const account = page.getByRole('button',{name:'Account (signed in)',exact:true});
  await expect(account).toBeVisible(); await expect(account.locator('img')).toHaveCount(0);
  avatar = 'https://photo.example.invalid/picture.jpg';
  const refreshed = page.waitForResponse('**/api/session'); await page.evaluate(()=>window.dispatchEvent(new Event('focus'))); await refreshed;
  await expect(account.locator('svg')).toHaveCount(2); expect(external).toEqual([]);
});

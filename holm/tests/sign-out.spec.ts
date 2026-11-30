import { expect, test } from '@playwright/test';

test('sign-out uses one Holm POST, handles refusal, and keeps an unsaved document in this tab', async ({page, context, baseURL}) => {
  const logoutPath = '/auth/logout?redirect=%2F';
  await context.addCookies([{name:'fixture_member', value:'yes', url:baseURL!, httpOnly:true}]);
  await page.route('**/api/session', async route => {
    const signedIn = (await context.cookies()).some(c => c.name === 'fixture_member');
    await route.fulfill({json: signedIn ? {signedIn:true, picture:null, logoutURL:logoutPath} : {signedIn:false}});
  });
  let attempts = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/auth/logout?*', async route => {
    attempts++;
    const req = route.request();
    expect(req.method()).toBe('POST'); expect(req.postData()).toBeNull();
    expect(req.url()).toBe(new URL(logoutPath, baseURL).href);
    expect(await req.headerValue('accept')).toBe('application/json');
    expect(await req.headerValue('cookie')).toContain('fixture_member=yes');
    if (attempts === 1) return route.fulfill({status:503, body:'Unavailable'});
    await gate;
    return route.fulfill({contentType:'application/json', body:'{}', headers:{'Set-Cookie':'fixture_member=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax'}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Open settings'}).click();
  await page.locator('#auto-save').click();
  await page.getByRole('button',{name:'Close settings'}).click();
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem('profileV3'))).toBe(true);
  const disk = () => page.evaluate(() => ['files','currentDocument','profileV3'].map(k => localStorage.getItem(k)));
  const before = await disk();
  await page.locator('.monaco-editor .view-lines').click(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('Unsaved during sign-out');
  const avatar = page.getByRole('button',{name:'Holm account (signed in)'});
  await avatar.click();
  const logout = page.getByRole('button',{name:'Sign out',exact:true});
  await logout.click();
  await expect(page.getByRole('status',{name:'Notifications'})).toContainText('Could not confirm sign-out');
  await expect(avatar).toBeVisible(); await expect(logout).toBeEnabled();
  await page.keyboard.press('Enter');
  const pending = page.getByRole('button',{name:'Signing out…'});
  await expect(pending).toBeDisabled(); await pending.evaluate(el => (el as HTMLElement).click());
  release();
  const guest = page.getByRole('button',{name:'Holm account (signed out)'});
  await expect(guest).toHaveAttribute('aria-expanded','false');
  await expect(guest.locator('svg')).toHaveCount(1);
  await expect(guest.locator('svg')).toHaveClass(/\blucide-circle-user-round\b/);
  await expect(guest).toBeFocused(); await expect(page.getByRole('status',{name:'Notifications'})).toContainText('Signed out of Holm');
  expect(attempts).toBe(2); expect(context.pages()).toHaveLength(1);
  await expect(page.getByTestId('preview-pane')).toHaveText('Unsaved during sign-out');
  await expect(page.getByText('Unsaved',{exact:true})).toBeVisible();
  expect(await disk()).toEqual(before);
});

test('an invalid sign-out destination is not offered', async ({page}) => {
  let url = 'https://elsewhere.invalid/auth/logout';
  await page.route('**/api/session', route => route.fulfill({json:{signedIn:true,picture:null,logoutURL:url}}));
  await page.goto('/'); const avatar = page.getByRole('button',{name:'Holm account (signed in)'});
  await avatar.click();
  await expect(page.getByRole('link',{name:'Account',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toHaveCount(0);
  url='/api/other'; const refreshed=page.waitForResponse('**/api/session'); await page.evaluate(()=>window.dispatchEvent(new Event('focus'))); await refreshed;
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toHaveCount(0);
  await page.keyboard.press('Escape'); await expect(avatar).toHaveAttribute('aria-expanded','false');
});

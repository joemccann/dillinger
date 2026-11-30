import { useEffect, useState } from 'react';
import { Check, CircleUserRound, LogIn } from 'lucide-react';

type Account = { signedIn: boolean; picture: string | null };

function localPicture(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, location.origin);
    if (url.origin === location.origin && !url.username && !url.password &&
        (url.pathname === '/auth/avatar' || /^\/_holm\/members\/[^/]+\/avatar$/.test(url.pathname))) return url.href;
  } catch { /* A missing or invalid photo does not mean the member is signed out. */ }
  return null;
}

function AccountPhoto({src}: {src: string}) {
  const [failed, setFailed] = useState(false);
  return failed ? <CircleUserRound size={24} aria-hidden="true" /> :
    <img src={src} width={28} height={28} alt="" referrerPolicy="no-referrer" className="size-7 rounded-full object-cover" onError={() => setFailed(true)} />;
}

export function AccountLink() {
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    let request: AbortController | undefined;
    function clear() { request?.abort(); setAccount(null); }
    async function refresh() {
      if (document.hidden || !navigator.onLine) { clear(); return; }
      request?.abort();
      const controller = new AbortController(); request = controller;
      try {
        const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal });
        const data = response.ok && response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : null;
        if (!controller.signal.aborted) setAccount(typeof data?.signedIn === 'boolean' ? {signedIn: data.signedIn, picture: data.signedIn ? localPicture(data.picture) : null} : null);
      } catch { if (!controller.signal.aborted) setAccount(null); }
    }
    void refresh();
    // Recheck on return from hosted sign-in (including bfcache), account switches,
    // and session expiry. Don't show a cached identity on an offline/shared tab.
    window.addEventListener('pageshow', refresh);
    window.addEventListener('pagehide', clear);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', clear);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 120_000);
    return () => {
      request?.abort(); window.clearInterval(timer);
      window.removeEventListener('pageshow', refresh); window.removeEventListener('pagehide', clear);
      window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh);
      window.removeEventListener('offline', clear); document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const label = account === null ? 'Holm account' : account.signedIn ? 'Holm account (signed in)' : 'Sign in to Holm';
  return <a href="/auth/account?redirect=/" rel="noreferrer" aria-label={label} title={label}
    className="holm-account-link relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-invert transition-colors hover:text-plum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-plum">
    {account?.picture ? <AccountPhoto key={account.picture} src={account.picture} /> :
      account?.signedIn === false ? <LogIn size={22} aria-hidden="true" /> : <CircleUserRound size={22} aria-hidden="true" />}
    {account?.signedIn && <Check size={13} strokeWidth={3.5} aria-hidden="true" className="absolute bottom-1 right-1 rounded-full bg-plum p-px text-bg-navbar ring-2 ring-bg-navbar" />}
  </a>;
}

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Check, CircleUserRound } from 'lucide-react';
import { useWorkspace } from './memberWorkspace';
import { useStore } from '@/stores/store';
import { useToast } from '@/components/ui/Toast';

type Account = { signedIn: boolean; picture: string | null; logoutURL: string | null };
const accountURL = '/auth/account?redirect=/';
const triggerClass = 'holm-account-link relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-invert transition-colors hover:text-plum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-plum';
const itemClass = 'block w-full rounded px-3 py-2 text-left text-sm text-text-invert hover:bg-bg-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-plum';

function localURL(value: unknown, allowedPath: RegExp): string | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, location.origin);
    if (url.origin === location.origin && !url.username && !url.password && allowedPath.test(url.pathname)) return url.href;
  } catch { /* Ignore malformed URLs. */ }
  return null;
}

function AccountPhoto({src}: {src: string}) {
  const [failed, setFailed] = useState(false);
  return failed ? <CircleUserRound size={24} aria-hidden="true" /> :
    <img src={src} width={28} height={28} alt="" referrerPolicy="no-referrer" className="size-7 rounded-full object-cover" onError={() => setFailed(true)} />;
}

function AccountActions({account, signOut, busy, trigger}: {
  account: Account | null; signOut: () => void; busy: boolean; trigger: RefObject<HTMLButtonElement>;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const label = account === null ? 'Account' : `Account (signed ${account.signedIn ? 'in' : 'out'})`;
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return <div ref={root} className="relative" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }} onKeyDown={e => {
    if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); trigger.current?.focus(); }
  }}>
    <button type="button" ref={trigger} className={triggerClass} aria-expanded={open} aria-controls="holm-account-actions"
      aria-label={label} title={label} onClick={() => setOpen(value => !value)}>
      {account?.picture ? <AccountPhoto key={account.picture} src={account.picture} /> : <CircleUserRound size={22} aria-hidden="true" />}
      {account?.signedIn && <Check size={13} strokeWidth={3.5} aria-hidden="true" className="absolute bottom-1 right-1 rounded-full bg-plum p-px text-bg-navbar ring-2 ring-bg-navbar" />}
    </button>
    <div id="holm-account-actions" hidden={!open} className="absolute right-0 top-full z-10 mt-1 w-48 max-w-[90vw] rounded bg-bg-navbar p-1 shadow-lg">
      <a className={itemClass} href={accountURL} rel="noreferrer">{account?.signedIn === false ? 'Sign in' : 'Account'}</a>
      {account?.signedIn && account.logoutURL && <button type="button" className={`holm-signout ${itemClass}`} aria-disabled={busy} onClick={signOut}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>}
      <p className="border-t border-border-settings px-3 py-2 text-xs text-text-muted">{useWorkspace.getState().member ? 'Documents save privately to your account.' : 'Documents stay in this browser.'}</p>
    </div>
  </div>;
}

export function AccountLink() {
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const request = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const {notify} = useToast();

  const refresh = useCallback(async () => {
    request.current?.abort();
    if (document.hidden || !navigator.onLine) { setAccount(null); return null; }
    const controller = new AbortController(); request.current = controller;
    let next: Account | null = null;
    try {
      const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal });
      const data = response.ok && response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : null;
      if (controller.signal.aborted) return null;
      const activeMember = useWorkspace.getState().member;
      if (activeMember && data && (data.signedIn === false || data.memberId !== activeMember)) {
        document.documentElement.style.visibility = 'hidden';
        useStore.setState({isDirty:false});
        location.reload();
        return null;
      }
      if (typeof data?.signedIn === 'boolean') next = {
        signedIn: data.signedIn,
        picture: data.signedIn ? localURL(data.picture, /^(?:\/auth\/avatar|\/_holm\/members\/[^/]+\/avatar)$/) : null,
        logoutURL: data.signedIn ? localURL(data.logoutURL, /^\/auth\/logout$/) : null,
      };
    } catch { /* Offline and plain static previews have unknown status. */ }
    if (controller.signal.aborted) return null;
    setAccount(next); return next;
  }, []);

  useEffect(() => {
    function clear() { request.current?.abort(); setAccount(null); }
    function update() { if (!pending.current) void refresh(); }
    update();
    window.addEventListener('pageshow', update); window.addEventListener('pagehide', clear);
    window.addEventListener('focus', update); window.addEventListener('online', update);
    window.addEventListener('offline', clear); document.addEventListener('visibilitychange', update);
    const timer = window.setInterval(update, 120_000);
    return () => {
      request.current?.abort(); window.clearInterval(timer);
      window.removeEventListener('pageshow', update); window.removeEventListener('pagehide', clear);
      window.removeEventListener('focus', update); window.removeEventListener('online', update);
      window.removeEventListener('offline', clear); document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);
  useEffect(() => {
    if (restoreFocus.current && !account?.signedIn) trigger.current?.focus({preventScroll:true});
    restoreFocus.current = false;
  }, [account]);

  async function signOut() {
    if (!account?.logoutURL || pending.current) return;
    if (useWorkspace.getState().member && useStore.getState().isDirty && !window.confirm('Sign out and discard unsaved account edits? Cancel to save or export first.')) return;
    pending.current = true; setBusy(true); request.current?.abort();
    try {
      const response = await fetch(account.logoutURL, {
        method: 'POST', credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
        headers: {Accept: 'application/json'}, cache: 'no-store', referrerPolicy: 'same-origin',
      });
      if (!response.ok) throw new Error();
      if (useWorkspace.getState().member) {
        document.documentElement.style.visibility = 'hidden'; useStore.setState({isDirty:false}); location.reload(); return;
      }
      restoreFocus.current = true;
      // Recheck the cookie via Holm. A reload would destroy an unsaved manual-mode draft.
      const session = await refresh();
      if (session?.signedIn !== false) throw new Error();
      notify('Signed out');
    } catch { notify('Could not confirm sign-out. Check your connection and account.'); }
    finally { pending.current = false; setBusy(false); }
  }
  return <AccountActions key={account?.signedIn ? 'member' : 'visitor'} account={account} busy={busy} signOut={signOut} trigger={trigger} />;
}

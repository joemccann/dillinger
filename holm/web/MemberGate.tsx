import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from '@/stores/store';
import { LoadingScreen } from './LoadingScreen';
import { useWorkspace } from './memberWorkspace';

// Keep this outside the toolbar: zen mode unmounts the avatar. Restoring a page
// from browser history must not reveal the previous member before revalidation.
export function MemberGate({children}:{children:ReactNode}) {
  const member = useWorkspace(s=>s.member);
  const [state,setState] = useState<'ready'|'checking'|'failed'>('ready');
  const [attempt,retry] = useState(0);
  useEffect(()=>{
    if (!member) return;
    let seq=0;
    function conceal() { ++seq; document.getElementById('member-content')!.hidden=true; setState('checking'); }
    async function verify() {
      if (document.hidden) { conceal(); return; }
      const token=++seq;
      try {
        const res=await fetch('/api/session',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)});
        if (!res.ok) throw new Error();
        const session=await res.json();
        if (token!==seq) return;
        if (!session.signedIn || session.memberId!==member) {
          conceal(); useStore.setState({isDirty:false}); location.reload(); return;
        }
        document.getElementById('member-content')!.hidden=false; setState('ready');
      } catch { if (token===seq) setState('failed'); }
    }
    function foreground() { conceal(); void verify(); }
    function restored(e:PageTransitionEvent) { if (e.persisted) foreground(); }
    if (attempt) foreground();
    window.addEventListener('pagehide',conceal); window.addEventListener('pageshow',restored);
    document.addEventListener('visibilitychange',foreground); window.addEventListener('focus',foreground);
    return ()=>{ ++seq; window.removeEventListener('pagehide',conceal); window.removeEventListener('pageshow',restored);
      document.removeEventListener('visibilitychange',foreground); window.removeEventListener('focus',foreground); };
  },[member,attempt]);
  if (!member) return <>{children}</>;
  return <>{state==='checking' && <LoadingScreen message="Checking your session…" />}
    {state==='failed' && <main className="grid min-h-dvh place-content-center gap-3 p-6 text-center"><p role="alert">Could not verify your session. Your documents are hidden.</p><button className="underline" onClick={()=>retry(n=>n+1)}>Retry connection</button></main>}
    <div id="member-content" hidden={state!=='ready'}>{children}</div></>;
}

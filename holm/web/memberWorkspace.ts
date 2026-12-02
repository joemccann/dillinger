import { create } from 'zustand';
import { useStore } from '@/stores/store';
import { DEFAULT_SETTINGS, DEFAULT_DOCUMENT_BODY, type Document } from '@/lib/types';
import { DEFAULT_DOCUMENT_TITLE } from '@/lib/document';

export const useWorkspace = create(() => ({member:'', error:'', saving:false}));
let revision = 0, epoch = 0, frozen = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let tail: Promise<boolean> = Promise.resolve(true);
const options = {credentials:'same-origin', cache:'no-store', redirect:'error'} as const;

// Start the guest writer OR the member writer, never both in the same page lifetime.
export async function loadMemberWorkspace(): Promise<boolean> {
  const session = await fetch('/api/session', {...options, signal:AbortSignal.timeout(10000)});
  if (session.status === 404) return false; // Plain static preview.
  if (!session.ok) throw new Error();
  const identity = await session.json();
  if (!identity.signedIn || !identity.memberId) return false; // Compatible with identity-only hosts.
  const member = identity.memberId;
  const res = await fetch('/api/workspace',{...options, headers:{'X-Dillinger-Member':member},signal:AbortSignal.timeout(10000)});
  if (!res.ok) throw new Error();
  const data = await res.json();
  if (!Number.isSafeInteger(data.revision) || !Array.isArray(data.documents)) throw new Error();
  revision = data.revision;
  const docs:Document[] = data.documents.length ? data.documents : [{id:crypto.randomUUID(),title:DEFAULT_DOCUMENT_TITLE,body:DEFAULT_DOCUMENT_BODY,createdAt:new Date().toISOString()}];
  useWorkspace.setState({member});
  const settings = {...DEFAULT_SETTINGS};
  // Honor this device's editor preferences but never hydrate its documents.
  try {
    const prefs = JSON.parse(localStorage.getItem('profileV3') ?? '{}');
    for (const k of Object.keys(settings) as (keyof typeof settings)[]) {
      if (typeof settings[k] === 'boolean' && typeof prefs?.[k] === 'boolean') Object.assign(settings,{[k]:prefs[k]});
    }
  } catch { /* Private saves don't require browser storage. */ }
  useStore.setState({documents:docs,currentDocument:docs[0],settings,sidebarOpen:!revision,isDirty:!revision,
    persist:() => { void saveMember(); }, persistChange:() => {} });
  useStore.subscribe((s,p) => {
    if (s.settings !== p.settings) {
      try { localStorage.setItem('profileV3',JSON.stringify(s.settings)); } catch { /* Session-only preferences. */ }
      if (s.settings.enableAutoSave !== p.settings.enableAutoSave) { ++epoch; clearTimeout(timer); }
    }
    if (s.documents === p.documents) return;
    useStore.setState({isDirty:true});
    clearTimeout(timer);
    if (s.settings.enableAutoSave) {
      const generation = epoch;
      timer = setTimeout(() => { void saveMember(generation); },2000);
    }
  });
  return true;
}
export function saveMember(autoEpoch?: number):Promise<boolean> {
  clearTimeout(timer);
  const documents = useStore.getState().documents;
  const member = useWorkspace.getState().member;
  const run = async () => {
    if (frozen || !member || (autoEpoch !== undefined && autoEpoch !== epoch)) return false;
    useWorkspace.setState({saving:true});
    try {
      const res = await fetch('/api/workspace',{...options,method:'PUT',headers:{'Content-Type':'application/json','X-Dillinger-Member':member},
        body:JSON.stringify({revision,documents}),signal:AbortSignal.timeout(15000)});
      if (!res.ok) {
        frozen = [401,403,409].includes(res.status);
        throw new Error(res.status === 409 ? 'Another device saved first. Download your edits before reloading.' :
          res.status === 413 ? 'The account library exceeds 512 KiB. Export or shorten documents before retrying.' :
          frozen ? 'Your session changed. Export unsaved edits before reloading.' : 'Save failed. Export your work or retry Save Session.');
      }
      const ack = await res.json();
      if (ack.revision !== revision+1) throw new Error('Save not confirmed. Export your work before reloading.');
      revision = ack.revision;
      useStore.setState({isDirty:useStore.getState().documents !== documents});
      useWorkspace.setState({error:''});
      return true;
    } catch (e) {
      useWorkspace.setState({error:e instanceof Error ? e.message : 'Could not confirm the save. Please export your work.'});
      return false;
    } finally { useWorkspace.setState({saving:false}); }
  };
  tail = tail.then(run,run);
  return tail;
}

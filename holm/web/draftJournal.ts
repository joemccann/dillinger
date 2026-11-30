import { create } from 'zustand';
import type { Document } from '@/lib/types';
import { useStore } from '@/stores/store';
import { clearCommitted, listDrafts, putDraft, readDraft, type Draft, type DraftInfo, type DraftRef } from './draftDB';

interface JournalState {
  trusted: boolean;
  manualOptIn: boolean;
  offers: DraftInfo[];
  progress: { id: string; generation: number; stage: 'pending' | 'ready' } | null;
  error: string;
}
export const useJournal = create<JournalState>(() => ({trusted:false, manualOptIn:false, offers:[], progress:null, error:''}));
// Never reuse a writer on reload or duplicate-tab: a revision number is local to one renderer.
let writer: string | undefined;
let generation = 0;
const latest = new Map<string,DraftRef>();
const pending = new Map<string,Draft>();
const origins = new Map<string,DraftRef>(); // restored copy ID -> source checkpoint
let tail: Promise<void> = Promise.resolve();
function enqueue(work: () => Promise<void>) {
  tail = tail.then(work).catch(report);
}
function report(error: unknown) {
  const reason = error instanceof DOMException && error.name === 'QuotaExceededError' ? 'Not enough browser storage space.' : error instanceof RangeError ? error.message : 'Check browser storage permissions and available space.';
  useJournal.setState({error:`Draft journal unavailable. ${reason} Download your current Markdown or retry.`, progress:null});
}
export async function refreshDrafts() {
  try { useJournal.setState({offers:(await listDrafts()).filter(ref => ref.writer !== writer)}); }
  catch (error) { report(error); }
}
function enabled() {
  const {trusted, manualOptIn} = useJournal.getState();
  return trusted && (useStore.getState().settings.enableAutoSave || manualOptIn);
}
function checkpoint(doc: Document) {
  if (!enabled()) return;
  try { writer ??= crypto.randomUUID(); } catch (error) { report(error); return; }
  const ref = {writer,id:doc.id,generation:++generation};
  latest.set(doc.id,ref);
  const queued = pending.has(doc.id);
  pending.set(doc.id,{...ref,title:doc.title,body:doc.body,updated:Date.now()});
  useJournal.setState({progress:{id:doc.id,generation,stage:'pending'}});
  if (queued) return; // Coalesce input while storage is busy; keep the newest immutable snapshot.
  enqueue(async () => {
    const draft = pending.get(doc.id)!; pending.delete(doc.id);
    await putDraft(draft);
    if (useJournal.getState().progress?.generation === draft.generation) {
      useJournal.setState({progress:{id:draft.id,generation:draft.generation,stage:'ready'}, error:''});
    }
  });
}
export function initializeJournal(trusted: boolean) {
  useJournal.setState({trusted});
  void refreshDrafts();
  useStore.subscribe((state,prev) => {
    if (state.settings.enableAutoSave !== prev.settings.enableAutoSave) useJournal.setState({manualOptIn:false, progress:null});
    const doc = state.currentDocument;
    if (!doc || state.documents === prev.documents) return;
    const before = prev.documents.find(d => d.id === doc.id);
    if (!before || before.title !== doc.title || before.body !== doc.body) checkpoint(doc);
  });
}
export function setManualOptIn(value: boolean) {
  useJournal.setState({manualOptIn:value,progress:null});
  const {isDirty,currentDocument} = useStore.getState();
  if (value && isDirty && currentDocument) checkpoint(currentDocument);
}
export function retryJournal() {
  useJournal.setState({error:''}); void refreshDrafts();
  const state = useStore.getState();
  if (state.isDirty && state.currentDocument) checkpoint(state.currentDocument);
}

// Capture the request's journal generations before waiting for the Web Lock. A
// scoped write can acknowledge only its own document, never the rest of the library.
export function onCommitOf(documents: Document[], onlyId?: string): () => void {
  const inScope = (id: string) => onlyId === undefined || onlyId === id;
  const own = Array.from(latest.values()).filter(ref => inScope(ref.id));
  const recovered = Array.from(origins.entries()).filter(([id]) => inScope(id) && documents.some(d => d.id === id));
  const refs = [...own, ...recovered.map(([,ref]) => ref)];
  return () => {
    if (!refs.length) return;
    enqueue(async () => {
      await clearCommitted(refs);
      for (const ref of own) {
        if (latest.get(ref.id) === ref) latest.delete(ref.id);
        if (useJournal.getState().progress?.generation === ref.generation) useJournal.setState({progress:null});
      }
      for (const [id] of recovered) origins.delete(id);
      if (recovered.length) await refreshDrafts();
    });
  };
}
export async function restoreCopy(ref: DraftInfo) {
  try {
    const row = await readDraft(ref);
    if (!row) { await refreshDrafts(); return; } // Changed/saved in another tab; never consume a stale offer.
    const state = useStore.getState();
    const exists = Array.from(origins.entries()).some(([id,r]) => r.writer === row.writer && r.id === row.id && r.generation === row.generation && state.documents.some(d=>d.id === id));
    if (!exists) {
      const copy: Document = {id:crypto.randomUUID(), title:`${row.title} (recovery copy)`, body:row.body, createdAt:new Date().toISOString()};
      origins.set(copy.id,ref);
      useStore.setState({documents:[...state.documents,copy],currentDocument:copy,isDirty:true});
    }
    state.persist(); // Same stale-tab checks, error UI and commit boundary as Save session.
  } catch (error) { report(error); }
}

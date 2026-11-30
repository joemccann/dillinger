// Holm-only persistence policy. Preferences, explicit document operations and
// revocable autosaves share conflict detection, not permission to write bodies.
import { initializeJournal, onCommitOf } from './draftJournal';
import { create } from 'zustand';
import { useStore, type StoreChange } from '@/stores/store';
import { DEFAULT_DOCUMENT_BODY, DEFAULT_SETTINGS, type Document, type UserSettings } from '@/lib/types';
import { DEFAULT_DOCUMENT_TITLE, ensureExtension, sanitizeDownloadFilename } from '@/lib/document';

const keys = ['files', 'currentDocument', 'profileV3'] as const;
type Key = typeof keys[number];
type Snapshot = Record<Key, string | null>;
const lockName = 'dillinger.local-session';
interface Status { message: string; action: 'retry' | 'reload' | null; preferenceError: string }
export const useRecovery = create<Status>(() => ({ message: '', action: null, preferenceError: '' }));
let baseline: Snapshot | undefined;
let blocked = false;
// Seeded with the hydrated library (or the pristine welcome document), never a live mutable edit.
let committedDocs: Document[] = [];
let policyEpoch = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending: (() => void) | undefined;
let retryDocument: (() => void) | undefined;

function read(): Snapshot {
  return { files: localStorage.getItem('files'), currentDocument: localStorage.getItem('currentDocument'), profileV3: localStorage.getItem('profileV3') };
}
function warn(message: string, action: Status['action']) {
  useStore.setState({ isDirty: true });
  useRecovery.setState({ message, action });
}
function isDoc(value: unknown): value is Document {
  if (!value || typeof value !== 'object') return false;
  const d = value as Partial<Document>;
  return typeof d.id === 'string' && !!d.id && typeof d.title === 'string' && typeof d.body === 'string' && typeof d.createdAt === 'string';
}
function isProfile(value: unknown): value is Partial<UserSettings> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([k,v]) => k === 'tabSize' ? Number.isInteger(v) && v >= 1 && v <= 16 : k === 'keybindings' ? ['default','vim','emacs'].includes(v) : !(k in DEFAULT_SETTINGS) || typeof v === 'boolean');
}
function hydrate() {
  const issues: string[] = [];
  let docs: Document[] = [], current: Document | null = null, settings = DEFAULT_SETTINGS;
  try {
    baseline = read();
    const parse = (key: Key): unknown => {
      try { return baseline![key] === null ? undefined : JSON.parse(baseline![key]!); }
      catch { issues.push(key); return undefined; }
    };
    const files = parse('files'), selected = parse('currentDocument'), profile = parse('profileV3');
    if (Array.isArray(files)) {
      const ids = new Set<string>();
      for (const doc of files) {
        if (!isDoc(doc) || ids.has(doc.id)) { issues.push('files'); continue; }
        ids.add(doc.id); docs.push(doc);
      }
    } else if (files !== undefined) issues.push('files');
    if (profile !== undefined) {
      if (isProfile(profile)) settings = { ...DEFAULT_SETTINGS, ...profile };
      else issues.push('profileV3');
    }
    if (isDoc(selected)) {
      current = docs.find(d => d.id === selected.id) ?? null;
      if (!current) {
        if (docs.length) issues.push('currentDocument is missing from files');
        docs.push(selected); current = selected;
      }
      else if (current.body !== selected.body || current.title !== selected.title) {
        // Torn legacy write: neither copy may be silently discarded.
        docs.push({ ...selected, id: crypto.randomUUID(), title: `${selected.title} (recovered copy)` });
        issues.push('currentDocument differs from files');
      }
    } else if (selected != null) issues.push('currentDocument');
  } catch { issues.push('storage permissions'); }
  if (!docs.length) docs = [{ id: String(Date.now()), title: DEFAULT_DOCUMENT_TITLE, body: DEFAULT_DOCUMENT_BODY, createdAt: new Date().toISOString() }];
  committedDocs = docs;
  useStore.setState({ documents: docs, currentDocument: current ?? docs[0], settings, sidebarOpen: baseline?.files == null, isDirty: !baseline?.files });
  if (issues.length) {
    blocked = true;
    warn(`Cannot safely load ${Array.from(new Set(issues)).join(', ')}. Editing in memory only. Download recovery data before reloading.`, 'reload');
  }
}
// On first visit the generated welcome document has no disk copy, but leaving
// it untouched loses no work. Never waive the guard for edited or torn data.
export function shouldWarnBeforeUnload(): boolean {
  const state = useStore.getState();
  const untouchedWelcome = !blocked && baseline?.files === null && baseline.currentDocument === null && state.documents === committedDocs;
  return state.isDirty && !untouchedWelcome;
}

function conflict() {
  blocked = true;
  warn('Storage changed in another tab. This tab will not overwrite it. Download your edits before reloading.', 'reload');
}
async function locked<T>(work: (raw: Snapshot) => T, fail: (reason: string) => void): Promise<T | undefined> {
  if (blocked) return;
  if (!navigator.locks) { fail('Safe saving requires HTTPS or localhost and a browser with Web Locks.'); return; }
  try {
    return await navigator.locks.request(lockName, () => {
      if (blocked || !baseline) return;
      const observed = read();
      if (keys.some(k => observed[k] !== baseline![k])) { conflict(); return; }
      return work(baseline);
    });
  } catch (e) {
    fail(e instanceof DOMException && e.name === 'QuotaExceededError'
      ? 'Browser storage is out of space.' : 'Browser storage write failed. Check permissions.');
  }
}
function write(raw: Snapshot, key: Key, bytes: string) {
  if (raw[key] !== bytes) localStorage.setItem(key, bytes);
  raw[key] = bytes; // A retry can complete our own partial write, not overwrite a foreign one.
}
export function savePreferences() {
  const settings = useStore.getState().settings;
  void locked(raw => {
    if (settings !== useStore.getState().settings) return; // A newer preference request superseded this one.
    write(raw, 'profileV3', JSON.stringify(settings));
    useRecovery.setState({ preferenceError: '' });
  }, reason => useRecovery.setState({ preferenceError: `Preferences not saved: ${reason}` }));
}

type DocWrite = Exclude<StoreChange, {kind:'settings'} | {kind:'body'}> |
  { kind:'manual' } | { kind:'auto'; doc: Document; epoch: number };

function saveDocuments(intent: DocWrite) {
  if (blocked) return;
  const snapshot = useStore.getState();
  const doc = intent.kind === 'auto' ? intent.doc : snapshot.currentDocument;
  const id = 'id' in intent ? intent.id : doc?.id;
  const acknowledge = intent.kind === 'select' ? undefined : onCommitOf(snapshot.documents, intent.kind === 'manual' ? undefined : id);
  const validAuto = () => intent.kind !== 'auto' || (intent.epoch === policyEpoch && useStore.getState().settings.enableAutoSave);
  useStore.setState({ isDirty: true });
  const run = (retry = false) => locked(raw => {
    const latest = useStore.getState();
    if (retry && (!validAuto() || latest.documents !== snapshot.documents || latest.currentDocument !== snapshot.currentDocument)) {
      retryDocument = undefined;
      warn('The previous save no longer matches this session. Download your edits or use Save session explicitly.', null);
      return;
    }
    if (!validAuto()) return; // Timer may have fired before opt-out but still be waiting for this lock.
    let next = committedDocs;
    switch (intent.kind) {
      case 'manual': next = snapshot.documents; break;
      case 'auto': next = next.map(d => d.id === id ? {...d, body: intent.doc.body} : d); break;
      case 'create': if (doc && !next.some(d => d.id === id)) next = [...next, doc]; break;
      case 'delete': next = next.filter(d => d.id !== id); break;
      case 'rename': next = next.map(d => d.id === id && doc ? {...d, title: doc.title} : d); break;
      case 'select': break; // Persist the selected *committed* copy, never its in-memory body.
    }
    if (intent.kind !== 'select') {
      write(raw, 'files', JSON.stringify(next));
      committedDocs = next;
    }
    const selected = next.find(d => d.id === snapshot.currentDocument?.id) ?? null;
    write(raw, 'currentDocument', JSON.stringify(selected));
    const clean = raw.files === JSON.stringify(latest.documents) && raw.currentDocument === JSON.stringify(latest.currentDocument);
    useStore.setState({ isDirty: !clean });
    // Metadata-only writes cannot retire checkpoints containing a different body or title.
    const journalVersion = snapshot.documents.find(d => d.id === id);
    const saved = next.find(d => d.id === id);
    if (intent.kind === 'manual' || intent.kind === 'delete' || (journalVersion && saved?.body === journalVersion.body && saved.title === journalVersion.title)) acknowledge?.();
    if (clean || retry) {
      retryDocument = undefined;
      useRecovery.setState({message:'', action:null});
    }
    return clean;
  }, reason => {
    if (!validAuto()) return;
    retryDocument = () => run(true);
    warn(`Not saved: ${reason} Download your edits or retry.`, 'retry');
  });
  return run();
}

/** True only after both document keys match the current session under the lock. */
export async function saveSession(): Promise<boolean> {
  cancelPending();
  return (await saveDocuments({kind:'manual'})) === true;
}

export function retryDocumentSave() { retryDocument?.(); }
function cancelPending() { clearTimeout(timer); pending = undefined; }
function flushPending() { const send = pending; cancelPending(); send?.(); }
export function initializeSession() {
  useStore.setState({
    persist: () => { void saveSession(); },
    persistChange: change => {
      if (change.kind === 'settings') { savePreferences(); return; }
      if (change.kind === 'body') { useStore.setState({isDirty:true}); return; }
      // Creation, selection and rename retain the original switch-before-debounce
      // behavior only for a separately authorized automatic edit.
      flushPending();
      saveDocuments(change);
    },
  });
  hydrate();
  initializeJournal(!blocked);
  useStore.subscribe((state, previous) => {
    if (state.settings.enableAutoSave !== previous.settings.enableAutoSave) {
      ++policyEpoch; cancelPending(); // Off -> on cannot revive an old request.
    }
    const doc = state.currentDocument;
    if (blocked || !state.settings.enableAutoSave || !doc || doc.id !== previous.currentDocument?.id || doc.body === previous.currentDocument.body) return;
    const intent = {kind:'auto', doc, epoch:policyEpoch} as const;
    cancelPending(); pending = () => saveDocuments(intent);
    timer = setTimeout(flushPending, 2000);
  });
  window.addEventListener('storage', event => {
    if (!blocked && (event.key === null || keys.some(k => k === event.key))) {
      try { const now = read(); if (baseline && keys.some(k => now[k] !== baseline![k])) conflict(); }
      catch {
        blocked = true;
        warn('Cannot verify this tab’s storage baseline. Download your edits before retrying loading.', 'reload');
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPending();
  });
}
function download(text: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function downloadDraft() {
  const doc = useStore.getState().currentDocument;
  if (doc) download(doc.body, 'text/markdown;charset=utf-8', ensureExtension(sanitizeDownloadFilename(doc.title), '.md'));
}
export function downloadRecovery() {
  const { documents, currentDocument, settings } = useStore.getState();
  // Include unreadable JSON verbatim; never enumerate other apps' localStorage.
  download(JSON.stringify({ documents, currentDocument, settings, original: baseline }, null, 2), 'application/json', 'dillinger-recovery.json');
}

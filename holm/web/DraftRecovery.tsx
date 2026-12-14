import { useStore } from '@/stores/store';
import { restoreCopy, retryJournal, setManualOptIn, useJournal } from './draftJournal';
import { downloadDraft } from './session';

export function JournalConsent() {
  const auto = useStore(s => s.settings.enableAutoSave);
  const {trusted, manualOptIn} = useJournal();
  if (!trusted || auto) return null;
  return <div className="text-sm text-text-invert">
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={manualOptIn} onChange={e => setManualOptIn(e.target.checked)} />
      Keep recovery drafts on this device for this tab (Auto Save is off)
    </label>
    {!manualOptIn && <p className="text-xs text-text-muted">New edits are memory-only until saved. Earlier checkpoints remain until a successful save.</p>}
  </div>;
}

export function DraftRecovery() {
  const auto = useStore(s => s.settings.enableAutoSave);
  const id = useStore(s => s.currentDocument?.id);
  const {manualOptIn, progress, offers, error} = useJournal();
  return <div className="shrink-0 bg-bg-primary px-4 text-sm">
    <span className="sr-only" role="status" aria-live="polite">{(auto || manualOptIn) && progress?.id === id && progress && (progress.stage === 'ready' ? 'Draft checkpointed on this device.' : 'Checkpoint pending…')}</span>
    {error && <div><p role="alert" aria-label="Draft journal">{error}</p>
      <button className="mr-4 min-h-11 underline" onClick={downloadDraft}>Download current draft (.md)</button>
      <button className="min-h-11 underline" onClick={retryJournal}>Retry journal</button></div>}
    {offers.length > 0 && <section className="max-h-32 overflow-auto border-b py-1" aria-label="Available recovery drafts">
      <p>Recovery drafts on this device. Save a draft as a new document, along with the rest of this tab’s session.</p>
      <ul>{offers.map(ref => <li key={JSON.stringify([ref.writer,ref.id])}>
        <button className="min-h-11 underline" onClick={() => void restoreCopy(ref)}>Save recovery copy: {ref.title} · {new Date(ref.updated).toLocaleString()}</button>
      </li>)}</ul>
    </section>}
  </div>;
}

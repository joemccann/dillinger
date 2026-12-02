import { useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { useWorkspace } from './memberWorkspace';
import { AccountLink } from './AccountLink';
import { Navbar } from '@/components/navbar/Navbar';
import { DocumentTitle } from '@/components/editor/DocumentTitle';
import { MonacoEditor } from '@/components/editor/MonacoEditor';
import { MarkdownPreview } from '@/components/preview/MarkdownPreview';
import { DeleteConfirmModal } from '@/components/modals/DeleteConfirmModal';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { LocalSidebar } from './LocalSidebar';
import { KeyboardShortcuts } from '@/components/ui/KeyboardShortcuts';
import { useToast } from '@/components/ui/Toast';
import { importDocumentFile } from './fileImport';
import { useImageUpload } from './localClipboard';
import { DraftRecovery, JournalConsent } from './DraftRecovery';
import { useRecovery, downloadDraft, downloadRecovery, savePreferences, retryDocumentSave, shouldWarnBeforeUnload } from './session';
import { useStore } from '@/stores/store';

function focusSidebarToggle() {
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('button[aria-label="Toggle sidebar"]')?.focus());
}

export function LocalEditor() {
  const {member, saving, error:memberError} = useWorkspace();
  const dirty = useStore(s => s.isDirty);
  const sidebar = useStore(s => s.sidebarOpen);
  const preview = useStore(s => s.previewVisible);
  const settings = useStore(s => s.settingsOpen);
  const zen = useStore(s => s.zenMode);
  const shortcutsOpen = useStore(s => s.shortcutsOpen);
  const documentId = useStore(s => s.currentDocument?.id);
  const title = useStore(s => s.currentDocument?.title);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const { upload } = useImageUpload();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { notify } = useToast();
  const editorSection = useRef<HTMLElement>(null);
  useEffect(() => {
    const mobile = matchMedia('(max-width: 639px)');
    const update = () => {
      const panel = editorSection.current;
      if (!panel) return;
      panel.inert = mobile.matches && sidebar && !zen;
      if (panel.inert) document.querySelector<HTMLElement>('[aria-label="Close documents"]')?.focus();
    };
    update(); mobile.addEventListener('change', update);
    return () => { mobile.removeEventListener('change', update); };
  }, [sidebar, zen]);
  const returnFocus = useRef<HTMLElement | null>(null);
  const dialogOpen = settings || shortcutsOpen || confirmDelete;
  // The article is static HTML outside the editor's React root. Keep it out
  // of zen mode and the tab order while an editor dialog is active.
  useEffect(() => {
    const article = document.querySelector<HTMLElement>('body > #home-content');
    if (!article) return;
    article.hidden = zen;
    article.inert = dialogOpen;
    return () => { article.hidden = false; article.inert = false; };
  }, [zen, dialogOpen]);
  const { message, action: recoveryAction, preferenceError } = useRecovery();
  const store = useStore.getState;
  useEffect(() => {
    if (!dialogOpen && returnFocus.current) {
      const target = returnFocus.current; returnFocus.current = null;
      if (target.isConnected && !target.matches(':disabled')) target.focus();
      else focusSidebarToggle();
    }
  }, [dialogOpen]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (shouldWarnBeforeUnload()) event.preventDefault(); };
    const shortcuts = (event: KeyboardEvent) => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      if (dialog) {
        if (event.key === 'Tab') {
          const buttons = dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, [tabindex="0"]');
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }
        return;
      }
      if (event.key === '?' && event.target instanceof HTMLElement && !event.target.closest('input, textarea, .monaco-editor, [contenteditable=true]')) {
        returnFocus.current = event.target; store().toggleShortcuts();
      }
      if (event.key === 'Escape' && store().sidebarOpen && editorSection.current?.inert) {
        store().toggleSidebar(); focusSidebarToggle();
        return;
      }
      if (event.key === 'Escape' && store().zenMode) store().setZenMode(false);
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        store().setZenMode(!store().zenMode);
      }
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('keydown', shortcuts);
    return () => { window.removeEventListener('beforeunload', warn); window.removeEventListener('keydown', shortcuts); };
  }, [store]);

  async function importFile(file?: File) {
    if (!file) return;
    if (file.type.startsWith('image/')) {
      const result = await upload(file);
      if (result) store().insertMarkdownAtCursor(`\n${result.markdown}\n`);
      return;
    }
    try {
      const { body } = await importDocumentFile(file);
      store().createImportedDocument(file.name, body);
      notify(`Imported "${file.name}"`);
    } catch (error) { notify(error instanceof Error ? error.message : 'Failed to import file'); }
  }

  if (title === undefined) return <main role="alert" className="p-6">Dillinger could not load this browser’s documents. Check site storage permissions before reloading. No documents have been cleared.</main>;
  return <main className="relative flex h-dvh overflow-hidden animate-fade-in" onDragEnter={e => {
    if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); dragDepth.current++; setDragging(true); }
  }} onDragLeave={() => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (!dragDepth.current) setDragging(false);
  }} onDragOver={e => e.preventDefault()} onDrop={e => {
    e.preventDefault(); dragDepth.current = 0; setDragging(false); void importFile(e.dataTransfer.files[0]);
  }}>
    {dragging && <div className="pointer-events-none absolute inset-0 z-modal flex flex-col items-center justify-center gap-4 bg-bg-primary/90 text-center">
      <div className="grid size-20 place-items-center rounded-full bg-plum/20 text-plum"><Upload size={40} /></div>
      <div><p className="text-xl font-semibold">Drop your file here</p><p className="mt-1 text-text-muted">Supports markdown, HTML, and image files</p></div>
    </div>}
    {!zen && sidebar && <LocalSidebar onClose={() => { store().toggleSidebar(); focusSidebarToggle(); }}
      onDelete={button => { returnFocus.current = button; setConfirmDelete(true); }} />}
    <section ref={editorSection} className={`editor-workspace flex min-w-0 flex-1 flex-col ${zen ? 'bg-bg-primary' : ''}`}>
      {!zen && <>
        <div className="editor-toolbar shrink-0" onClickCapture={e => {
          const button = e.target instanceof Element && e.target.closest('button');
          if (button) returnFocus.current = button;
        }}>
          <Navbar>
            <AccountLink />
          </Navbar>
        </div>
        <DocumentTitle />
      </>}
      {member && <p role="status" className="px-4 py-1 text-xs text-text-muted">{saving ? 'Saving…' : dirty ? 'Unsaved account changes' : 'Saved to your account'}</p>}
      {!member && <DraftRecovery />}
      {memberError && <div role="alert" className="px-4 py-2">{memberError} <button className="underline" onClick={downloadRecovery}>Export workspace</button></div>}
      {preferenceError && <div className="border-b bg-bg-primary px-4 py-2 text-sm">
        <p role="alert" aria-label="Preference storage">{preferenceError}</p>
        {recoveryAction !== 'reload' && <button className="min-h-11 underline" onClick={savePreferences}>Retry preferences</button>}
      </div>}
      {message && <div className="border-b bg-bg-primary px-4 py-2 text-sm">
        <p role="alert" aria-label="Storage recovery">{message}</p>
        <button className="mr-4 min-h-11 underline" onClick={downloadDraft}>Download current Markdown</button>
        <button className="mr-4 min-h-11 underline" onClick={downloadRecovery}>Download recovery data</button>
        {recoveryAction === 'retry' && <button className="min-h-11 underline" onClick={retryDocumentSave}>Retry save</button>}
        {recoveryAction === 'reload' && <button className="min-h-11 underline" onClick={() => { if (window.confirm('Reload from storage? Any edits made only in this tab will be lost. Download recovery data first.')) location.reload(); }}>Retry loading</button>}
      </div>}
      <div className={zen ? 'relative mx-auto flex w-full max-w-3xl min-h-0 flex-1 px-4 py-12' : 'flex min-h-0 flex-1'}>
        {zen && <button aria-label="Exit zen mode" title="Exit zen mode" className="absolute right-4 top-4 rounded text-text-muted hover:text-text-invert focus-visible:ring-2 focus-visible:ring-plum" onClick={() => store().setZenMode(false)}><X size={24} /></button>}
        <div className={`min-h-0 min-w-0 border-border-light ${zen ? 'flex-1 overflow-hidden rounded-lg border' : `w-full border-r ${preview ? 'sm:w-1/2' : ''}`}`}><MonacoEditor key={documentId} externalAutosave /></div>
        {!zen && preview && <div className="hidden min-h-0 w-1/2 bg-[#FAFBFC] sm:block"><MarkdownPreview /></div>}
      </div>
      {/* Preserve Dillinger's footer geometry without executing third-party ad code. */}
      {!zen && <div id="logobar" aria-hidden="true" />}
    </section>
    <KeyboardShortcuts isOpen={shortcutsOpen} onClose={store().toggleShortcuts} />
    <SettingsModal>{!member && <JournalConsent />}</SettingsModal>
    <DeleteConfirmModal isOpen={confirmDelete} documentTitle={title} onClose={() => setConfirmDelete(false)} onConfirm={() => {
      const { currentDocument, documents, deleteDocument } = store();
      if (currentDocument && documents.length > 1) deleteDocument(currentDocument.id);
      setConfirmDelete(false);
    }} />
  </main>;
}

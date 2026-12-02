import { createRoot } from 'react-dom/client';
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/editor/edcore.main.js';
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';
import 'katex/dist/katex.min.css';
import '@/app/globals.css';
import './loading.css';
import './toolbar.css';
import './preview.css';
import '../site/reading-colors.css';
import { ToastProvider } from '@/components/ui/Toast';
import { initializeSession } from './session';
import { loadMemberWorkspace } from './memberWorkspace';
import { MemberGate } from './MemberGate';
import { LocalEditor } from './LocalEditor';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
const root = createRoot(document.getElementById('root')!);
function open(guest:boolean) {
  if (guest) initializeSession();
  root.render(<ToastProvider><MemberGate><LocalEditor /></MemberGate></ToastProvider>);
}
// Leave the prerendered opening screen in place until the workspace is ready.
void loadMemberWorkspace().then(member => open(!member)).catch(() => {
  root.render(<main className="p-6"><p role="alert">Could not open your documents. No documents were changed.</p>
    <button onClick={() => location.reload()}>Retry</button> · <button onClick={() => open(true)}>Work in this browser only</button></main>);
});

import { createRoot } from 'react-dom/client';
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/editor/edcore.main.js';
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';
import 'katex/dist/katex.min.css';
import '@/app/globals.css';
import './toolbar.css';
import './preview.css';
import '../site/reading-colors.css';
import { ToastProvider } from '@/components/ui/Toast';
import { initializeSession } from './session';
import { LocalEditor } from './LocalEditor';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
initializeSession();
createRoot(document.getElementById('root')!).render(
  <ToastProvider><LocalEditor /></ToastProvider>,
);

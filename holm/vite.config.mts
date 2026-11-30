import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import theme from '../tailwind.config';
import { contentPages } from './contentPages';

// All paths are relative to the npm package root, not to the static server root.
const root = resolve('holm/web');
const output = resolve('dist/holm');
if (existsSync(output) && readdirSync(output).some(name => name !== 'web' && name !== 'holm.json')) {
  throw new Error('Unexpected file outside dist/holm/web. Inspect the package before rebuilding.');
}

export default defineConfig({
  root,
  plugins: [contentPages(), {
    name: 'holm-package-metadata',
    writeBundle() { copyFileSync(resolve('holm/holm.json'), resolve(output, 'holm.json')); },
  }],
  publicDir: false,
  envDir: false,
  envPrefix: [],
  resolve: { alias: [
    { find: '@/lib/editor-export', replacement: resolve(root, 'fileExport.ts') },
    { find: '@/lib/import', replacement: resolve(root, 'fileImport.ts') },
    { find: '@/hooks/useImageUpload', replacement: resolve(root, 'localClipboard.ts') },
    { find: '@', replacement: resolve('.') },
  ] },
  esbuild: { jsx: 'automatic' },
  css: { postcss: { plugins: [tailwindcss({ ...theme, content: ['./components/**/*.tsx', './holm/web/**/*.tsx', './holm/site/**/*.tsx', './app/**/guide/page.tsx', './app/**/compare/**/page.tsx'] })] } },
  build: {
    outDir: resolve(output, 'web'), emptyOutDir: true,
    rollupOptions: { input: [resolve(root, 'index.html'), resolve(root, '404.html'), resolve('holm/site/reading.css')] },
  },
});

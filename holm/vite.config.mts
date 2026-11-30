import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import theme from '../tailwind.config';
import { contentPages } from './contentPages';

// All paths are relative to the npm package root, not to the static server root.
const root = resolve('holm/web');
const output = resolve('dist/holm');
const api = resolve(output, 'api');
if (existsSync(output) && readdirSync(output, {withFileTypes: true}).some(entry =>
  !(entry.isDirectory() && ['web','api'].includes(entry.name)) && !(entry.isFile() && entry.name === 'holm.json'))) {
  throw new Error('Unexpected Holm package entry. Inspect the package before rebuilding.');
}
if (existsSync(api) && readdirSync(api, {withFileTypes: true}).some(entry => !entry.isFile() || entry.name !== 'main.js')) {
  throw new Error('Unexpected entry in dist/holm/api. Only the session handler belongs here.');
}

export default defineConfig({
  root,
  plugins: [contentPages(), {
    name: 'holm-package-metadata',
    writeBundle() {
      copyFileSync(resolve('holm/holm.json'), resolve(output, 'holm.json'));
      mkdirSync(api, {recursive: true});
      copyFileSync(resolve('holm/api/main.js'), resolve(api, 'main.js'));
    },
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

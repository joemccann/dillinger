import { createServer, type Plugin } from 'vite';

/** Render the allowlisted, trusted TSX articles on the build machine only.
 * No Next build, running server, upstream checkout or network is required. */
export function contentPages(): Plugin {
  let content: typeof import('./site/render');
  return {
    name: 'holm-static-content', apply: 'build', enforce: 'post',
    async buildStart() {
      const loader = await createServer({
        configFile: false, envDir: false, publicDir: false, appType: 'custom',
        esbuild: { jsx: 'automatic' }, optimizeDeps: { noDiscovery: true },
        server: { middlewareMode: true, hmr: false, watch: null },
      });
      try { content = await loader.ssrLoadModule('/holm/site/render.tsx') as typeof content; }
      finally { await loader.close(); }
    },
    transformIndexHtml(html, context) {
      if (context.path !== '/index.html') return html;
      return html.replace('<!-- opening-screen -->', () => content.opening).replace('<!-- homepage-content -->', () => content.home);
    },
    generateBundle(_, bundle) {
      const style = Object.values(bundle).find(asset => asset.type === 'asset' && asset.names.includes('reading.css'));
      if (!style) this.error('Missing stylesheet for the static Dillinger pages');
      for (const [fileName, source] of Object.entries(content.renderPages('/' + style.fileName))) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

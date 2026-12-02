import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import Guide from '../../app/(content)/guide/page';
import StackEdit from '../../app/(content)/compare/stackedit/page';
import Typora from '../../app/(content)/compare/typora/page';
import HackMD from '../../app/(content)/compare/hackmd/page';
import MarkdownLivePreview from '../../app/(content)/compare/markdownlivepreview/page';
import MarkLiveEdit from '../../app/(content)/compare/marklivedit/page';
import { LoadingScreen } from '../web/LoadingScreen';
import { HomepageContent } from './HomepageContent';
import { Features, Compare, Integrations, MarkdownForAI, comparisons } from './ReferencePages';
import { pages } from './pages';

const articles = { features: Features, guide: Guide, compare: Compare, integrations: Integrations, ai: MarkdownForAI };
const details: Record<string, () => ReactNode> = { stackedit: StackEdit, typora: Typora, hackmd: HackMD, markdownlivepreview: MarkdownLivePreview, marklivedit: MarkLiveEdit };

function ContentDocument({ title, css, children }: { title: string; css: string; children: ReactNode }) {
  return <html lang="en"><head>
    <meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
    <meta httpEquiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; manifest-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'"/>
    <title>{title} | Dillinger</title><link rel="stylesheet" href={css}/>
  </head><body className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
    <header className="relative flex flex-col items-start gap-2 bg-bg-navbar px-4 py-3 sm:h-14 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-0">
      <a href="/" className="text-xl font-bold tracking-wide text-plum">DILLINGER</a>
      <nav aria-label="Site navigation" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-invert sm:gap-6">
        {pages.map(({slug, nav}) => <a key={slug} href={`/${slug}/`} className="hover:text-plum">{nav}</a>)}
        <a href="/" className="absolute right-4 top-3 rounded bg-plum px-4 py-1.5 font-medium text-bg-sidebar sm:static">Open Editor</a>
      </nav>
    </header>
    <main className="reading flex-1">{children}</main>
    <footer className="bg-bg-navbar px-6 py-8 text-sm text-text-muted"><div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 sm:flex-row">
      <span>Dillinger — The last Markdown editor you will ever need.</span>
      <div className="flex flex-wrap justify-center gap-6"><a href="https://dillinger.io/privacy">Privacy at dillinger.io</a><a href="https://dillinger.io/changelog">Upstream changelog</a><a href="https://github.com/joemccann/dillinger">GitHub</a></div>
    </div></footer>
  </body></html>;
}

export const opening = renderToStaticMarkup(<LoadingScreen message="Opening Dillinger…" />);
export const home = renderToStaticMarkup(<HomepageContent />);

export function renderPages(css: string): Record<string, string> {
  const html = (title: string, children: ReactNode) => '<!doctype html>\n' + renderToStaticMarkup(<ContentDocument title={title} css={css}>{children}</ContentDocument>);
  const result: Record<string, string> = {};
  for (const {slug, title} of pages) {
    const Article = articles[slug];
    result[`${slug}/index.html`] = html(title, <Article />);
  }
  for (const [slug, name] of comparisons) {
    const Article = details[slug];
    result[`compare/${slug}/index.html`] = html(`Dillinger vs ${name}`, <>
      <p className="mx-auto max-w-4xl px-6 pt-8 text-sm text-text-muted">This comparison describes the original editor at dillinger.io. Here, guests save in the browser and signed-in users save privately to their account. PDF export creates a file on your device. External storage providers and Emacs bindings are not available.</p>
      <Article />
    </>);
  }
  return result;
}

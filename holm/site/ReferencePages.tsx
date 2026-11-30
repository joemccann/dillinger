const features = [
  ['Monaco Editor', 'The same editing engine as VS Code, with Markdown highlighting, multiple cursors, and find and replace.'],
  ['Live Preview', 'See the rendered document beside its source on a wide screen.'],
  ['Cloud Sync', 'The original site can connect to five providers. On Holm, import and export local files rather than connecting an account.'],
  ['Export Anywhere', 'Choose Markdown, HTML, or styled HTML from the export menu. HTML downloads are sanitized. For a PDF, use Print / Save as PDF and pick your browser’s PDF destination.'],
  ['Zen Mode', 'Hide the toolbar and preview to write in a single centered column. Press Escape to return.'],
  ['Editor Keybindings', 'Use the default bindings or switch to Vim in Settings. Emacs is not available in this build.'],
  ['Drag and Drop', 'Drop Markdown or HTML to open it as a document. Paste or drop a PNG, JPEG, GIF, or WebP to insert it in your text.'],
  ['Dark Mode', 'Toggle Night Mode in Settings for a darker editor and preview.'],
  ['Auto Save', 'Save in this browser while you write, or turn Auto Save off and use Save Session explicitly.'],
  ['AI-Ready Formatting', 'Write prompts or documentation in Markdown, then copy the result into the tool of your choice.'],
];

const providers = [
  ['GitHub', 'README files, release notes, and repository documentation.'],
  ['Dropbox', 'Markdown notes and drafts stored alongside your other files.'],
  ['Google Drive', 'Documents you keep in Drive and share with collaborators.'],
  ['OneDrive', 'Markdown files stored with your Microsoft documents.'],
  ['Bitbucket', 'Repository READMEs and project documentation.'],
];

export const comparisons = [
  ['stackedit', 'StackEdit', 'Two browser-based editors for writing Markdown and viewing the result side by side.'],
  ['hackmd', 'HackMD', 'HackMD focuses on collaboration. Dillinger offers an individual writing space that opens without an account.'],
  ['markdownlivepreview', 'Markdown Live Preview', 'Compare a minimal scratchpad with Dillinger’s multi-document library and Monaco editor.'],
  ['typora', 'Typora', 'Typora is an installed desktop editor with inline formatting. Dillinger shows source and preview separately in your browser.'],
  ['marklivedit', 'MarkLiveEdit', 'Compare a lightweight editor with Dillinger’s document management and editing controls.'],
];

const openEditor = <a href="/" className="inline-block rounded bg-plum px-6 py-3 font-medium text-bg-sidebar hover:opacity-90">Open the Editor</a>;

export function Features() {
  return <article className="mx-auto max-w-4xl px-6 py-16">
    <h1 className="mb-4 text-4xl font-bold">Features</h1>
    <p className="mb-12 max-w-2xl text-lg text-text-muted">Write, preview, and share Markdown. Here’s what’s available in the Holm edition of Dillinger.</p>
    <div className="grid gap-8 sm:grid-cols-2">{features.map(([name, text]) => <section key={name} className="space-y-2"><h2 className="text-xl font-semibold">{name}</h2><p className="leading-relaxed text-text-muted">{text}</p></section>)}</div>
    <div className="mt-16 border-t border-border-light pt-8 text-center"><p className="mb-4 text-text-muted">Ready to start writing?</p>{openEditor}</div>
  </article>;
}

export function Integrations() {
  return <article className="mx-auto max-w-4xl px-6 py-16">
    <h1 className="mb-4 text-4xl font-bold">Integrations</h1>
    <p className="mb-12 max-w-2xl text-lg text-text-muted">The original Dillinger connects to the five services below. This Holm editor does not link cloud accounts, read remote files, or save changes back to a provider.</p>
    <div className="space-y-12">{providers.map(([name, text]) => <section key={name} id={name.toLowerCase().replaceAll(' ', '-')} className="border-b border-border-light pb-12 last:border-0">
      <h2 className="mb-3 text-2xl font-bold">{name}</h2><p className="leading-relaxed text-text-muted">{text}</p>
    </section>)}</div>
    <div className="mt-12 border-t border-border-light pt-8 text-center"><h2 className="mb-3 text-2xl font-bold">Working with a local file</h2><p className="mb-6 text-text-muted">Download a Markdown file from your provider, use Import to open it here, then choose Export as to take the edited copy with you.</p>{openEditor}</div>
  </article>;
}

export function Compare() {
  return <article className="mx-auto max-w-4xl px-6 py-16">
    <h1 className="mb-4 text-4xl font-bold">Compare Markdown Editors</h1>
    <p className="mb-12 max-w-2xl text-lg text-text-muted">Choosing a Markdown editor depends on your workflow. These comparisons describe the original Dillinger; the Holm edition works with local files.</p>
    <div className="space-y-6">{comparisons.map(([slug, name, text]) => <a key={slug} href={`/compare/${slug}/`} className="block rounded-lg border border-border-light p-6 transition-colors hover:border-plum">
      <h2 className="mb-2 text-xl font-semibold">Dillinger vs {name}</h2><p className="text-text-muted">{text}</p>
    </a>)}</div>
    <div className="mt-16 border-t border-border-light pt-8 text-center">{openEditor}</div>
  </article>;
}

const useCases = [
  ['Prompt Engineering', 'Separate instructions, examples, and source material with headings and fenced code blocks.'],
  ['AI Content Editing', 'Paste a Markdown response into the editor. Check its headings, tables, and code in the preview before exporting it.'],
  ['Documentation', 'Write a README or how-to guide in an ordinary text format that both readers and models can follow.'],
  ['Knowledge Base Authoring', 'Keep notes structured and portable so you can reuse them in a knowledge base or retrieval pipeline.'],
];

export function MarkdownForAI() {
  return <article className="mx-auto max-w-4xl px-6 py-16">
    <div className="mb-16"><p className="mb-3 text-sm font-medium uppercase tracking-wider text-plum">AI-Ready Editing</p>
      <h1 className="mb-6 text-4xl font-bold leading-tight">Every LLM speaks markdown.<br/><span className="text-text-muted">Dillinger is the editor that speaks it back.</span></h1>
      <p className="mb-8 max-w-2xl text-lg text-text-muted">Write and preview structured text for a model or pipeline. This editor doesn’t send your document to an AI service.</p>{openEditor}</div>
    <section className="mb-16"><h2 className="mb-8 text-2xl font-bold">Why Markdown for AI</h2><p className="leading-relaxed text-text-muted">Headings name the task, lists separate instructions, and code fences distinguish code from prose. You can inspect that structure in the preview and copy the original Markdown when it’s ready.</p></section>
    <section className="mb-16"><h2 className="mb-8 text-2xl font-bold">Use Cases</h2><div className="grid gap-8 sm:grid-cols-2">{useCases.map(([name, text]) => <div key={name}><h3 className="mb-2 text-lg font-semibold">{name}</h3><p className="leading-relaxed text-text-muted">{text}</p></div>)}</div></section>
    <section className="mb-16"><h2 className="mb-8 text-2xl font-bold">By the Numbers</h2><div className="grid gap-8 sm:grid-cols-3">{[['3', 'direct download formats'], ['0', 'cloud connections required'], ['0', 'accounts required']].map(([n, label]) => <div key={label}><p className="text-3xl font-bold text-plum">{n}</p><p className="mt-1 font-medium">{label}</p></div>)}</div></section>
    <div className="border-t border-border-light pt-8 text-center"><h2 className="mb-3 text-2xl font-bold">Write for humans. Format for machines.</h2>{openEditor}</div>
  </article>;
}

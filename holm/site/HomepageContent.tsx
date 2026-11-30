import { pages } from './pages';

// Keep the structure and question order of app/page.tsx. Only describe features
// of this build as available here; the original also offers OAuth and server PDF.
const features = [
  ['Live Preview', 'Watch your Markdown render beside the editor as you type on a wide screen.'],
  ['No Signup', 'Open the editor and start writing. Save documents in your browser without an account.'],
  ['Cloud Sync', 'Available on dillinger.io. This Holm edition keeps documents on your device.'],
  ['Export Anywhere', 'Download Markdown or HTML, or save a PDF through your browser’s print dialog.'],
  ['Monaco Editor', 'The editing engine that powers VS Code, with syntax highlighting and optional Vim keybindings.'],
  ['Zen Mode', 'Strip away the toolbar and preview for a focused writing view.'],
  ['AI-Ready', 'Draft prompts and structured content in Markdown for ChatGPT, Claude, or another tool.'],
  ['Works Offline', 'Keep writing after the editor has loaded, even if your connection drops.'],
];

const faqs = [
  ['What is the best free online markdown editor?', 'Dillinger is a good fit if you want a browser editor with a live preview, local drafts, and portable files. You can start without installing software or creating an account.'],
  ['Does Dillinger require a signup?', 'No. Open this page and start writing. Saving a session uses storage in this browser, not an account.'],
  ['Does Dillinger support live preview?', 'Yes. On a wide screen the preview renders Markdown beside the editor as you type. Small screens keep the space for writing.'],
  ['Can I sync Dillinger with GitHub, Dropbox, or Google Drive?', 'The original Dillinger supports those services, OneDrive, and Bitbucket. Cloud accounts are not connected in this Holm edition. Use Import and Export as to move a file yourself.'],
  ['Can I export markdown to PDF or HTML?', 'Choose Export as → Print / Save as PDF, then select the PDF destination in your browser. You can also download plain or styled HTML directly. Neither action uploads your document.'],
  ['How is Dillinger different from StackEdit or Typora?', 'Dillinger opens directly in a browser with a Markdown source pane and a live preview. StackEdit is also browser-based, while Typora is an installed desktop editor.'],
  ['Is Dillinger free?', 'Yes. Dillinger is open source, and the editor does not ask for a subscription or credit card.'],
  ['Does Dillinger work offline?', 'Once the editor has loaded you can keep writing and save in this browser. A fresh offline launch is not guaranteed. Export important documents: clearing site data can remove local drafts.'],
];

export function HomepageContent() {
  return <section id="home-content" aria-labelledby="dillinger-home-heading" className="reading bg-bg-primary px-6 py-16 text-text-primary sm:py-24">
    <div className="mx-auto max-w-4xl">
      <h1 id="dillinger-home-heading" className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">Online Markdown Editor with Live Preview</h1>
      <p className="mt-4 max-w-2xl text-lg text-text-muted">Dillinger is a free online Markdown editor with live preview. Open the editor and start writing — no signup needed.</p>
      <div className="mt-8 max-w-3xl space-y-5 text-base leading-relaxed">
        <p>Write Markdown in your browser and watch it render beside your text. There is no signup, no paywall, and nothing to install. On a phone the editor takes the full width so you have room to write.</p>
        <p>Save drafts in this browser, import a Markdown or HTML file, or download your work as Markdown, HTML, or styled HTML. To share a PDF, print the formatted document from the export menu. Unlike the original site, this Holm edition works with local files instead of connecting to cloud storage.</p>
        <p>Built on the Monaco editor that powers VS Code, Dillinger gives developers and writers a keyboard-friendly space for READMEs, documentation, blog posts, and prompts. Choose Vim keybindings, switch on night mode, or enter zen mode to focus on a single document.</p>
      </div>
      <h2 className="mt-16 text-2xl font-semibold">Why writers pick Dillinger</h2>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">{features.map(([name, description]) => <h3 key={name} className="text-base font-semibold">
        <span className="text-plum">{name}.</span>{' '}<span className="font-normal">{description}</span>
      </h3>)}</div>
      <h2 className="mt-16 text-2xl font-semibold">Frequently asked questions</h2>
      <dl className="mt-6 space-y-6">{faqs.map(([question, answer]) => <div key={question}>
        <dt className="text-lg font-semibold">{question}</dt><dd className="mt-2 leading-relaxed text-text-muted">{answer}</dd>
      </div>)}</dl>
      <nav aria-label="Learn more about Dillinger" className="mt-16 flex flex-wrap gap-4 text-sm">{pages.map(page => <a key={page.slug} href={`/${page.slug}/`} className="text-plum underline-offset-4 hover:underline">{page.label}</a>)}</nav>
    </div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJson }} />
  </section>;
}

const faqJson = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }).replace(/</g, '\\u003c');

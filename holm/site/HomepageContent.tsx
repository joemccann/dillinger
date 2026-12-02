import { pages } from './pages';

// Keep the structure and question order of app/page.tsx. Only describe features
// of this build as available here; the original also offers OAuth and server PDF.
const features = [
  ['Live Preview', 'Watch your Markdown render beside the editor as you type on a wide screen.'],
  ['No Signup', 'Open the editor and start writing. Save documents in your browser without an account.'],
  ['Private Account Saves', 'Sign in to save documents and reopen them on another device with the same account.'],
  ['Export Anywhere', 'Download Markdown, HTML or PDF directly from the editor.'],
  ['Monaco Editor', 'The editing engine that powers VS Code, with syntax highlighting and optional Vim keybindings.'],
  ['Zen Mode', 'Strip away the toolbar and preview for a focused writing view.'],
  ['AI-Ready', 'Draft prompts and structured content in Markdown for ChatGPT, Claude, or another tool.'],
  ['Works Offline', 'Guests can keep writing and saving after the editor has loaded. Account saves need a connection.'],
];

const faqs = [
  ['What is the best free online markdown editor?', 'Dillinger is a good fit if you want a browser editor with a live preview, local drafts, and portable files. You can start without installing software or creating an account.'],
  ['Does Dillinger require a signup?', 'No. Open this page and start writing. Guests save in this browser. Sign in to save privately to your account and open your documents on another device.'],
  ['Does Dillinger support live preview?', 'Yes. On a wide screen the preview renders Markdown beside the editor as you type. Small screens keep the space for writing.'],
  ['Can I sync Dillinger with GitHub, Dropbox, or Google Drive?', 'The original Dillinger supports those services, OneDrive, and Bitbucket. Here, saves go to your account, not to those services. Use Import and Export as to move a file yourself.'],
  ['Can I export markdown to PDF or HTML?', 'Choose Export as → PDF for a PDF file, or choose HTML or Styled HTML. These exports run on your device.'],
  ['How is Dillinger different from StackEdit or Typora?', 'Dillinger opens directly in a browser with a Markdown source pane and a live preview. StackEdit is also browser-based, while Typora is an installed desktop editor.'],
  ['Is Dillinger free?', 'Yes. Dillinger is open source, and the editor does not ask for a subscription or credit card.'],
  ['Does Dillinger work offline?', 'Once loaded, guests can keep writing and saving locally. Account saves require a connection; export unsaved work before leaving. A fresh offline launch is not guaranteed.'],
];

export function HomepageContent() {
  return <section id="home-content" aria-labelledby="dillinger-home-heading" className="reading bg-bg-primary px-6 py-16 text-text-primary sm:py-24">
    <div className="mx-auto max-w-4xl">
      <h1 id="dillinger-home-heading" className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">Online Markdown Editor with Live Preview</h1>
      <p className="mt-4 max-w-2xl text-lg text-text-muted">Dillinger is a free online Markdown editor with live preview. Open the editor and start writing — no signup needed.</p>
      <div className="mt-8 max-w-3xl space-y-5 text-base leading-relaxed">
        <p>Write Markdown in your browser and watch it render beside your text. There is no signup, no paywall, and nothing to install. On a phone the editor takes the full width so you have room to write.</p>
        <p>Sign in to save privately to your account, or keep guest drafts in this browser. Import a Markdown or HTML file, or download your work as Markdown, HTML, or styled HTML. To share a PDF, choose PDF in the export menu.</p>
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

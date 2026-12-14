import { isHtmlFilename, isMarkdownFilename, stripKnownExtension } from '@/lib/document';

/** Use the same conversion rules as the Next route without uploading the file. */
export async function importDocumentFile(file: File) {
  const title = stripKnownExtension(file.name);
  if (isMarkdownFilename(file.name)) return { title, body: await file.text() };
  if (!isHtmlFilename(file.name) && file.type !== 'text/html') {
    throw new Error('Please choose a .md, .txt, .markdown, .html, or .htm file');
  }
  const [html, { default: Turndown }] = await Promise.all([file.text(), import('turndown')]);
  if (!html.trim()) throw new Error('HTML content is required');
  // Template contents are inert. Never append imported nodes to the live document.
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll('script,style,title,link,meta,base,iframe,object,embed,template').forEach(node => node.remove());
  const converter = new Turndown({ bulletListMarker: '-', codeBlockStyle: 'fenced', headingStyle: 'atx' });
  converter.addRule('strikethrough', { filter: ['del', 's', 'strike'], replacement: content => `~~${content}~~` });
  return { title, body: converter.turndown(template.content).trim() };
}

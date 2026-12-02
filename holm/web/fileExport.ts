import { DOCUMENT_CSS, getExportFilename } from '@/lib/export';
import type { ExportFormat, ExportResult } from '../../lib/editor-export';

export const pdfExportLabel = 'PDF';
export const acceptedImages = 'image/png,image/jpeg,image/gif,image/webp';

async function portableDocument(markdown: string, title: string, styled: boolean): Promise<Document> {
  const [{ renderMarkdown }, { default: purifier }] = await Promise.all([import('@/lib/markdown'), import('dompurify')]);
  const doc = document.implementation.createHTMLDocument(title || 'Document');
  const charset = doc.createElement('meta'); charset.setAttribute('charset', 'UTF-8');
  const policy = doc.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  doc.head.prepend(charset, policy);
  const viewport = doc.createElement('meta'); viewport.name = 'viewport'; viewport.content = 'width=device-width, initial-scale=1';
  doc.head.append(viewport);
  doc.body.id = 'preview';
  doc.body.append(purifier.sanitize(await renderMarkdown(markdown), {
    USE_PROFILES: { html: true, mathMl: true, svg: true }, RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'form', 'base', 'meta', 'link'],
  }));
  // Portable math: retain KaTeX's native MathML, not its second, font-dependent HTML rendition.
  doc.body.querySelectorAll('.katex > .katex-mathml + .katex-html').forEach(node => node.remove());
  if (styled) {
    const style = doc.createElement('style'); style.textContent = DOCUMENT_CSS; doc.head.append(style);
  }
  return doc;
}

export async function exportDocumentFile(format: ExportFormat, markdown: string, title: string, styled = false): Promise<ExportResult> {
  if (!markdown) throw new Error('Markdown content is required');
  if (format === 'pdf') {
    const [{pdfBlob}, doc] = await Promise.all([import('./pdfExport'), portableDocument(markdown,title,false)]);
    return {kind:'download',filename:getExportFilename(title,'pdf'),blob:await pdfBlob(doc,title)};
  }
  if (format === 'markdown') {
    return { kind: 'download', filename: getExportFilename(title, 'md'), blob: new Blob([markdown], { type: 'text/markdown;charset=utf-8' }) };
  }
  const doc = await portableDocument(markdown, title, styled);
  return {
    kind: 'download', filename: getExportFilename(title, 'html'),
    blob: new Blob(['<!DOCTYPE html>\n', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }),
  };
}

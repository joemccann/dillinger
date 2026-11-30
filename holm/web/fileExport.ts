import { DOCUMENT_CSS, getExportFilename } from '@/lib/export';
import type { ExportFormat, ExportResult } from '../../lib/editor-export';

export const pdfExportLabel = 'Print / Save as PDF';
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

const PRINT_CSS = `
  @page { size: A4; margin: 20mm; }
  @media print {
    body { padding: 0; max-width: none; overflow-wrap: anywhere; print-color-adjust: exact; }
    pre, pre code { white-space: pre-wrap; overflow: visible; }
    tr, img { break-inside: avoid; }
    h1, h2, h3, h4, h5, h6 { break-after: avoid; }
  }`;

async function printDocument(markdown: string, title: string): Promise<ExportResult> {
  // Open during the click, before the asynchronous Markdown renderer runs.
  const preview = window.open('about:blank', '_blank');
  if (!preview) return { kind: 'handled', notice: 'Allow pop-ups for this site to open Print / Save as PDF.' };
  preview.opener = null;
  try {
    preview.document.body.textContent = 'Preparing print preview…';
    const doc = await portableDocument(markdown, getExportFilename(title, 'pdf').slice(0, -4), true);
    if (preview.closed) return { kind: 'handled' };
    const style = doc.createElement('style'); style.textContent = PRINT_CSS; doc.head.append(style);
    const target = preview.document;
    // Install the restrictive export CSP before attaching any document content.
    target.head.replaceChildren(...Array.from(doc.head.children, node => target.importNode(node, true)));
    target.body.replaceWith(target.importNode(doc.body, true));
    await Promise.all(Array.from(target.images, image => {
      image.loading = 'eager';
      return image.decode().catch(() => {}); // A blocked image must not prevent printing the text.
    }));
    if (!preview.closed) {
      preview.addEventListener('afterprint', () => preview.close(), { once: true });
      preview.focus();
      preview.print();
    }
    return { kind: 'handled' };
  } catch (error) {
    preview.close();
    throw error;
  }
}

export async function exportDocumentFile(format: ExportFormat, markdown: string, title: string, styled = false): Promise<ExportResult> {
  if (!markdown) throw new Error('Markdown content is required');
  if (format === 'pdf') return printDocument(markdown, title);
  if (format === 'markdown') {
    return { kind: 'download', filename: getExportFilename(title, 'md'), blob: new Blob([markdown], { type: 'text/markdown;charset=utf-8' }) };
  }
  const doc = await portableDocument(markdown, title, styled);
  return {
    kind: 'download', filename: getExportFilename(title, 'html'),
    blob: new Blob(['<!DOCTYPE html>\n', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }),
  };
}

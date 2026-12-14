export type ExportFormat = 'markdown' | 'html' | 'pdf';
export type ExportResult =
  | { kind: 'download'; blob: Blob; filename: string }
  | { kind: 'handled'; notice?: string };
export const pdfExportLabel = 'PDF';
export const acceptedImages = 'image/*';

/** Next transport. The Holm build binds this interface to local file operations. */
export async function exportDocumentFile(format: ExportFormat, markdown: string, title: string, styled?: boolean): Promise<ExportResult> {
  const response = await fetch(`/api/export/${format}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ markdown, title, styled }),
  });
  if (!response.ok) throw new Error('Export failed');
  const disposition = response.headers.get('Content-Disposition');
  return {
    kind: 'download', blob: await response.blob(),
    filename: disposition?.match(/filename="?([^"]+)"?/i)?.[1] ?? `${title}.${format === 'markdown' ? 'md' : format}`,
  };
}

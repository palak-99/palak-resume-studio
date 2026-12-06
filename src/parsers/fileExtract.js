/**
 * Extract plain text from an uploaded resume, entirely in the browser.
 * The heavy libraries are loaded on demand so they do not slow down the first page load.
 */

const MAX_BYTES = 8 * 1024 * 1024;

export async function extractTextFromFile(file) {
  if (file.size > MAX_BYTES) throw new Error('That file is larger than 8 MB. Please use a smaller file.');
  const name = file.name.toLowerCase();

  if (name.endsWith('.pdf') || file.type === 'application/pdf') return extractPdf(file);
  if (name.endsWith('.docx')) return extractDocx(file);
  if (name.endsWith('.txt') || file.type === 'text/plain') return file.text();
  if (name.endsWith('.doc')) throw new Error('Old .doc files are not supported. Save the file as .docx or PDF and try again.');
  throw new Error('Please choose a PDF, DOCX or TXT file.');
}

async function extractDocx(file) {
  const mammoth = await import('mammoth/mammoth.browser.js');
  const { value } = await (mammoth.default ?? mammoth).extractRawText({ arrayBuffer: await file.arrayBuffer() });
  if (!value.trim()) throw new Error('No text was found in this document.');
  return value.replace(/\n{3,}/g, '\n\n');
}

async function extractPdf(file) {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 12); n += 1) {
    const page = await (await pdf.getPage(n)).getTextContent();
    pages.push(linesFromItems(page.items));
  }
  const text = pages.join('\n').trim();
  if (!text) {
    throw new Error('This PDF has no selectable text (it may be a scan). OCR is not supported, so please paste the text instead.');
  }
  return text;
}

/** Group PDF text fragments into visual lines using their vertical position. */
export function linesFromItems(items) {
  const rows = [];
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const y = item.transform[5];
    const x = item.transform[4];
    let row = rows.find((r) => Math.abs(r.y - y) < 3);
    if (!row) { row = { y, parts: [] }; rows.push(row); }
    row.parts.push({ x, text: item.str, width: item.width ?? 0 });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      const parts = row.parts.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = null;
      for (const p of parts) {
        if (prevEnd !== null) line += p.x - prevEnd > 1.5 ? ' ' : '';
        line += p.text;
        prevEnd = p.x + p.width;
      }
      return line.replace(/\s{2,}/g, '  ').trim();
    })
    .join('\n');
}

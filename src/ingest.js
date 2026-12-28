// Reads TXT, PDF and DOCX in the browser. The PDF and DOCX readers load only when needed.
export const MAX_BYTES = 10 * 1024 * 1024;

// Returns the text of one file. Throws a plain message when the file has no readable text (for example a scanned image).
export async function fileToText(file) {
  const text = await readText(file);
  if (!text || text.replace(/\s/g, '').length < 30) {
    throw new Error(`${file.name} has no readable text. It may be a scanned image. Export a text-based PDF or DOCX.`);
  }
  return text;
}

async function readText(file) {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 10 MB.`);
  const name = file.name.toLowerCase();
  if (name.endsWith('.txt') || file.type === 'text/plain') return file.text();
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value;
  }
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist/build/pdf.mjs');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const parts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = '';
      for (const item of content.items) {
        line += item.str;
        if (item.hasEOL) { parts.push(line); line = ''; }
        else line += ' ';
      }
      if (line.trim()) parts.push(line);
    }
    return parts.join('\n');
  }
  throw new Error(`${file.name}: use TXT, PDF or DOCX.`);
}

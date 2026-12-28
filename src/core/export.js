// PDF and DOCX export, loaded on demand. Both take the same lines from builder.toLines().
const PAGE_H = 297; const PAGE_W = 210; const MARGIN = 16;

export async function renderPDF(lines) {
  const { jsPDF } = await import('jspdf');
  const sizes = [10.5, 10, 9.5, 9, 8.5];
  for (const base of sizes) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const width = PAGE_W - MARGIN * 2;
    let y = MARGIN;
    let fits = true;
    const write = (text, size, style, gap, bullet = false) => {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
      const wrapped = doc.splitTextToSize(text, width - (bullet ? 4 : 0));
      const h = wrapped.length * size * 0.42;
      if (y + h > PAGE_H - MARGIN) { fits = false; return; }
      if (bullet) { doc.text('•', MARGIN, y); doc.text(wrapped, MARGIN + 4, y); }
      else doc.text(wrapped, MARGIN, y);
      y += h + gap;
    };
    for (const l of lines) {
      if (l.t === 'name') write(l.text, base + 8, 'bold', 1.5);
      else if (l.t === 'contact') write(l.text, base - 0.5, 'normal', 3);
      else if (l.t === 'h') { y += 1.5; write(l.text, base, 'bold', 1); }
      else if (l.t === 'role') write(l.text, base, 'bold', 0.8);
      else if (l.t === 'bullet') write(l.text, base, 'normal', 0.6, true);
      else write(l.text, base, 'normal', 1.2);
    }
    if (fits) {
      doc.setProperties({ title: 'Resume', creator: 'Shortgrain' });
      return { blob: doc.output('blob'), fontSize: base, onepage: true };
    }
  }
  // Could not fit at the smallest size. Return the smallest attempt so the user can shorten it.
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.text('Too long for one page. Shorten the content and try again.', MARGIN, MARGIN);
  return { blob: doc.output('blob'), fontSize: 8.5, onepage: false };
}

export async function renderDOCX(lines) {
  const { Document, Packer, Paragraph, TextRun, AlignmentType } = await import('docx');
  const children = lines.map((l) => {
    if (l.t === 'name') return new Paragraph({ children: [new TextRun({ text: l.text, bold: true, size: 32 })], spacing: { after: 60 } });
    if (l.t === 'contact') return new Paragraph({ children: [new TextRun({ text: l.text, size: 19 })], spacing: { after: 120 } });
    if (l.t === 'h') return new Paragraph({ children: [new TextRun({ text: l.text, bold: true, size: 21 })], spacing: { before: 160, after: 60 } });
    if (l.t === 'role') return new Paragraph({ children: [new TextRun({ text: l.text, bold: true, size: 20 })], spacing: { before: 60, after: 20 } });
    if (l.t === 'bullet') return new Paragraph({ children: [new TextRun({ text: l.text, size: 20 })], bullet: { level: 0 }, spacing: { after: 20 } });
    return new Paragraph({ children: [new TextRun({ text: l.text, size: 20 })], alignment: AlignmentType.LEFT, spacing: { after: 60 } });
  });
  const doc = new Document({
    creator: 'Shortgrain',
    title: 'Resume',
    sections: [{ properties: { page: { margin: { top: 720, bottom: 720, left: 900, right: 900 } } }, children }],
  });
  return Packer.toBlob(doc);
}

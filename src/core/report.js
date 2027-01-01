// Flowing document on top of pdf.js: headings, paragraphs and tables that break pages by themselves.
import { createPdf, wrapText } from './pdf.js';

const LINE = 0.45; // line height in mm per point of size

/**
 * Creates the report. `accent` is the color of the headings; `footer` is the text repeated on every page, next to
 * the page number. The cursor is `doc.y`.
 */
export function createReport({ title, accent = '#1f2937', footer = '', margin = 16, page }) {
  const pdf = createPdf({ title, page });
  const width = pdf.page.width - margin * 2;
  const bottom = pdf.page.height - 18;
  const doc = { pdf, margin, width, y: margin };

  doc.newPage = () => {
    pdf.addPage();
    doc.y = margin;
  };
  /** Starts another page when `height` does not fit in this one. Returns true when it did. */
  doc.ensure = height => {
    if (doc.y + height <= bottom || doc.y === margin) return false;
    doc.newPage();
    return true;
  };
  doc.space = (height = 4) => (doc.y += height);
  doc.text = (text, { size = 10, bold = false, fill = '#1f2937', align = 'left', indent = 0, gap = 1.5 } = {}) => {
    const anchor = { left: margin + indent, center: margin + width / 2, right: margin + width }[align];
    for (const line of wrapText(text, width - indent, size, bold)) {
      doc.ensure(size * LINE);
      doc.y += size * LINE;
      pdf.text(line, anchor, doc.y - size * 0.1, { size, bold, fill, align });
    }
    doc.y += gap;
  };
  doc.heading = (text, size = 13) => {
    doc.ensure(size * LINE + 14); // never leaves a heading alone at the end of the page
    doc.space(3);
    doc.text(text, { size, bold: true, fill: accent, gap: 2 });
  };
  doc.rule = (stroke = '#d1d5db') => {
    pdf.line(margin, doc.y, margin + width, doc.y, { stroke });
    doc.y += 3;
  };
  /** Pairs "label: value", one per line. Empty values are left out. */
  doc.pairs = (pairs, options = {}) =>
    pairs
      .filter(([, value]) => value)
      .forEach(([label, value]) => doc.text(`${label}: ${value}`, { gap: 0.6, ...options }));
  doc.table = options => drawTable(doc, { accent, bottom, ...options });
  /** Finishes the pages and returns the bytes of the file. */
  doc.finish = () => {
    for (let i = 0; i < pdf.pageCount; i++) {
      pdf.goToPage(i);
      const style = { size: 8, fill: '#6b7280' };
      const top = pdf.page.height - 9;
      const [line] = wrapText(footer, width - 30, 8);
      pdf.text(line, margin, top, style);
      pdf.text(`Página ${i + 1} de ${pdf.pageCount}`, margin + width, top, { ...style, align: 'right' });
    }
    return pdf.bytes();
  };
  return doc;
}

/** columns: [{ title, width (share), align }]; rows: arrays of texts; `strong` marks rows in bold (totals). */
function drawTable(doc, { columns, rows, accent, bottom, size = 9, strong = () => false }) {
  const { pdf, margin, width } = doc;
  const shares = columns.reduce((sum, column) => sum + column.width, 0);
  let left = margin;
  const cells = columns.map(column => {
    const cell = { ...column, left, width: (column.width / shares) * width };
    left += cell.width;
    return cell;
  });
  const padding = 1.6;
  const lineHeight = size * LINE;

  const drawRow = (texts, { bold, fill, background }) => {
    const wrapped = cells.map((cell, i) => wrapText(texts[i] ?? '', cell.width - padding * 2, size, bold));
    const height = Math.max(...wrapped.map(lines => lines.length)) * lineHeight + padding * 2;
    if (doc.y + height > bottom && doc.y > margin) {
      doc.newPage();
      if (!background) drawHeader();
    }
    if (background) pdf.rect(margin, doc.y, width, height, { fill: background });
    cells.forEach((cell, i) => {
      const align = cell.align ?? 'left';
      const anchor = {
        left: cell.left + padding,
        center: cell.left + cell.width / 2,
        right: cell.left + cell.width - padding,
      };
      wrapped[i].forEach((line, n) =>
        pdf.text(line, anchor[align], doc.y + padding + lineHeight * (n + 0.8), { size, bold, fill, align })
      );
    });
    doc.y += height;
    if (!background) pdf.line(margin, doc.y, margin + width, doc.y, { stroke: '#e5e7eb' });
  };
  const drawHeader = () =>
    drawRow(
      columns.map(column => column.title),
      { bold: true, fill: '#ffffff', background: accent }
    );
  drawHeader();
  rows.forEach((row, i) => drawRow(row, { bold: strong(i), fill: '#1f2937' }));
  doc.y += 3;
}

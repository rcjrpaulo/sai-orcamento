// QR Code and PDF. The QR is read back by an independent decoder (jsQR); the PDF structure is checked byte by byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { qrModules } from '../../src/core/qr.js';
import { createPdf, jpegSize, textWidth, wrapText } from '../../src/core/pdf.js';
import { createReport } from '../../src/core/report.js';

/** Paints the modules with 4 pixels each and a quiet zone, and reads them. */
function decode(modules) {
  const scale = 4;
  const size = (modules.length + 8) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let i = 0; i < scale * scale; i++) {
        const at = (((y + 4) * scale + Math.floor(i / scale)) * size + (x + 4) * scale + (i % scale)) * 4;
        pixels.fill(0, at, at + 3);
      }
    })
  );
  return jsQR(pixels, size, size)?.data;
}

test('the QR Code is readable in every version', () => {
  // Byte capacity of versions 1 to 20 at level M (ISO/IEC 18004, table 7).
  const capacity = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666];
  capacity.forEach((bytes, i) => {
    const text = Array.from({ length: bytes }, (_, n) => String.fromCharCode(33 + ((n * 7 + i) % 90))).join('');
    const modules = qrModules(text);
    assert.equal(modules.length, (i + 1) * 4 + 17, `version ${i + 1}`);
    assert.equal(decode(modules), text, `version ${i + 1}`);
  });
  assert.equal(decode(qrModules('')), '');
  assert.throws(() => qrModules('x'.repeat(667)), /too long/);
});

/** Reads the PDF as single-byte text and confirms that the cross-reference table points to every object. */
function inspect(bytes) {
  const text = Buffer.from(bytes).toString('latin1');
  const start = Number(/startxref\n(\d+)\n%%EOF$/.exec(text)[1]);
  assert.equal(text.slice(start, start + 4), 'xref');
  const offsets = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map(m => Number(m[1]));
  offsets.forEach((at, i) => assert.ok(text.startsWith(`${i + 1} 0 obj\n`, at), `object ${i + 1}`));
  for (const [, size, body] of text.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g))
    assert.equal(body.length, Number(size));
  return text;
}
// Smallest header a JPEG reader needs: SOI, APP0, SOF0 (10 x 20 pixels).
const jpeg = (channels = 3) =>
  Uint8Array.from([255, 216, 255, 224, 0, 4, 0, 0, 255, 192, 0, 17, 8, 0, 20, 0, 10, channels, 0, 0, 0, 0]);

test('the PDF has valid structure, accents and escaped text', () => {
  const pdf = createPdf({ title: 'Orçamento (1)' });
  pdf.text('São João \\ (R$ 5,00) – “ok” 漢 \u202f', 10, 20, { bold: true, align: 'right' });
  pdf.text('girado', 50, 50, { rotate: 90, align: 'center' });
  pdf.line(0, 0, 10, 10, { dash: 1 });
  pdf.line(0, 0, 10, 10);
  pdf.rect(1, 1, 5, 5);
  pdf.rect(1, 1, 5, 5, { fill: '#ff0000', stroke: '#00ff00', lineWidth: 1 });
  pdf.circle(20, 20, 5);
  pdf.circle(20, 20, 5, { fill: '#0000ff' });
  pdf.qr(
    [
      [true, false],
      [false, true],
    ],
    10,
    10,
    20
  );
  assert.equal(pdf.jpeg(jpeg(), 0, 0, 30, 30), true);
  assert.equal(pdf.jpeg(jpeg(), 0, 40, 30, 30), true);
  assert.equal(pdf.jpeg(jpeg(1), 0, 40, 30, 30), true);
  assert.equal(pdf.jpeg(Uint8Array.from([1, 2, 3]), 0, 0, 30, 30), false);
  pdf.addPage();
  const text = inspect(pdf.bytes());
  assert.ok(text.includes('(S\u00e3o Jo\u00e3o \\\\ \\(R$ 5,00\\) \u0096 \u0093ok\u0094 ?  ) Tj'));
  assert.ok(text.includes('/Title (Or\u00e7amento \\(1\\))'));
  assert.ok(text.includes('1 0 0 rg\n0 1 0 RG'));
  assert.equal(text.match(/\/Subtype \/Image/g).length, 2, 'the same photo enters only once');
  assert.equal(text.match(/\/Type \/Page /g).length, 2);
});

test('JPEG size comes from the header and damaged files are refused', () => {
  assert.deepEqual(jpegSize(jpeg()), { width: 10, height: 20, channels: 3 });
  assert.equal(jpegSize(Uint8Array.from([255, 216, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null);
  assert.equal(jpegSize(Uint8Array.from([255, 216, 255, 224, 0, 4, 0, 0])), null);
});

test('text width and line breaks follow the font', () => {
  // "AA" in Helvetica: 2 x 667/1000 x 10 pt = 13.34 pt = 4.706 mm.
  assert.equal(textWidth('AA', 10).toFixed(3), '4.706');
  assert.equal(textWidth('ÁÃ', 10), textWidth('AA', 10));
  assert.ok(textWidth('b', 10, true) > textWidth('b', 10));
  assert.ok(textWidth('漢—', 10) > 0);
  const lines = wrapText('um texto que precisa de várias linhas\n\nfim', 20, 10);
  assert.ok(lines.length > 4 && lines.every(line => textWidth(line, 10) <= 20));
  assert.deepEqual(lines.slice(-2), ['', 'fim']);
  const cut = wrapText('a' + 'W'.repeat(40), 20, 10);
  assert.ok(cut.length > 1 && cut.every(line => textWidth(line, 10) <= 20));
  assert.equal(cut.join(''), 'a' + 'W'.repeat(40));
  assert.deepEqual(wrapText('WW', 0.1, 10), ['W', 'W']);
});

test('the report breaks pages, repeats the table header and numbers the pages', () => {
  const doc = createReport({ title: 'Relatório', footer: 'Rodapé' });
  doc.heading('Título');
  doc.pairs([
    ['Nome', 'Ana'],
    ['Vazio', ''],
  ]);
  doc.rule();
  doc.text('centro', { align: 'center' });
  const rows = Array.from({ length: 80 }, (_, i) => [`Item ${i + 1}`, `${i}`]);
  doc.table({
    columns: [
      { title: 'Descrição', width: 3 },
      { title: 'Valor', width: 1, align: 'right' },
    ],
    rows: [...rows, ['Total']],
    strong: i => i === 80,
  });
  assert.equal(doc.ensure(500), true);
  assert.equal(doc.ensure(500), false, 'an empty page is never skipped');
  const text = inspect(doc.finish());
  assert.ok(!text.includes('Vazio'));
  assert.equal(text.match(/\(Descri\u00e7\u00e3o\) Tj/g).length, 3);
  assert.ok(text.includes('(P\u00e1gina 1 de 4) Tj') && text.includes('(P\u00e1gina 4 de 4) Tj'));
  const landscape = createReport({ title: 'x', page: { width: 297, height: 210 } });
  landscape.text('a\n'.repeat(60));
  assert.ok(inspect(landscape.finish()).includes('/MediaBox [0 0 841.89 595.276]'));
});

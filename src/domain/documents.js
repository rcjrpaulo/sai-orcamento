// PDF of the quote and of the receipt.
import { brDate, longDate } from '../core/dates.js';
import { brl, plain } from '../core/money.js';
import { wrapText } from '../core/pdf.js';
import { qrModules } from '../core/qr.js';
import { createReport } from '../core/report.js';
import { fileName } from '../core/text.js';
import { NOT_A_TAX_INVOICE, receiptBalance, receiptStatement, schedule } from './messages.js';
import { lineTotal, quoteLabel, quoteTotals, validUntil } from './quotes.js';
import { COLORS } from './state.js';
import { amountInWords } from './words.js';

const INK = '#1f2937';
const MUTED = '#5b6470';
const PAPER = '#f4f3ef';
const BAND = 32;

export const quoteFileName = quote => `orcamento-${quoteLabel(quote.number)}-${fileName(quote.client.name)}.pdf`;
export const receiptFileName = receipt => `recibo-${quoteLabel(receipt.number)}-${fileName(receipt.payer)}.pdf`;

const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);
const logoBytes = logo => Uint8Array.from(atob(logo), char => char.charCodeAt(0));

/** Colored band with the logo, who is offering and the number of the document. */
function letterhead(doc, business, accent, kind, number) {
  const { pdf, margin, width } = doc;
  pdf.rect(0, 0, pdf.page.width, BAND, { fill: accent });
  let left = margin;
  if (business.logo) {
    pdf.rect(margin, 4, 24, 24, { fill: '#ffffff' });
    if (pdf.jpeg(logoBytes(business.logo), margin + 1, 5, 22, 22)) left += 29;
  }
  const room = width - (left - margin) - 48;
  const names = wrapText(business.name || 'Prestador de serviço', room, 15, true).slice(0, 2);
  const contact = [business.document && `CPF/CNPJ ${business.document}`, business.phone, business.city];
  const details = wrapText(contact.filter(Boolean).join('  |  '), room, 9).slice(0, 2);
  let top = (BAND - names.length * 6.5 - details.length * 4.4) / 2;
  names.forEach(line => pdf.text(line, left, (top += 6.5) - 1.3, { size: 15, bold: true, fill: '#ffffff' }));
  details.forEach(line => pdf.text(line, left, (top += 4.4), { size: 9, fill: '#ffffff' }));
  const right = margin + width;
  pdf.text(kind, right, 13.5, { size: 10, bold: true, align: 'right', fill: '#ffffff' });
  pdf.text(`Nº ${quoteLabel(number)}`, right, 22, { size: 18, bold: true, align: 'right', fill: '#ffffff' });
  doc.y = BAND + 8;
}

const startDocument = (business, kind, number, footer) => {
  const [, accent] = COLORS[business.color];
  const doc = createReport({ title: `${kind} ${quoteLabel(number)}`, accent, footer });
  letterhead(doc, business, accent, kind, number);
  return { doc, accent };
};

function clientBlock(doc, quote) {
  const { client } = quote;
  const top = doc.y;
  const left = doc.width * 0.62;
  const write = (text, options) =>
    wrapText(text, left, options.size, options.bold).forEach(line => {
      doc.y += options.size * 0.45;
      doc.pdf.text(line, doc.margin, doc.y, { fill: INK, ...options });
    });
  write('CLIENTE', { size: 8, bold: true, fill: MUTED });
  doc.space(1);
  write(client.name, { size: 13, bold: true });
  [client.document && `CPF/CNPJ ${client.document}`, client.phone, client.address].filter(Boolean).forEach(text => {
    doc.space(0.5);
    write(text, { size: 9.5 });
  });
  const right = doc.margin + doc.width;
  const dates = [
    ['DATA', brDate(quote.date)],
    ['VÁLIDO ATÉ', brDate(validUntil(quote))],
  ];
  dates.forEach(([label, value], i) => {
    doc.pdf.text(label, right, top + 3.6 + i * 12, { size: 8, bold: true, align: 'right', fill: MUTED });
    doc.pdf.text(value, right, top + 8.8 + i * 12, { size: 12, bold: true, align: 'right', fill: INK });
  });
  doc.y = Math.max(doc.y, top + 21) + 5;
}

const itemColumns = title => [
  { title, width: 50 },
  { title: 'Qtd.', width: 15, align: 'right' },
  { title: 'Preço', width: 17, align: 'right' },
  { title: 'Total', width: 18, align: 'right' },
];

function itemsTable(doc, title, items) {
  if (!items.length) return;
  doc.ensure(20); // a header never stays alone at the end of the page
  const rows = items.map(item => [
    item.description,
    `${plain(item.quantity)} ${item.unit}`,
    brl(item.price),
    brl(lineTotal(item)),
  ]);
  doc.table({ columns: itemColumns(title), rows });
}

function totalsBox(doc, accent, totals) {
  const lines = [
    [totals.materials > 0 && totals.services > 0, 'Serviços', totals.services],
    [totals.materials > 0 && totals.services > 0, 'Materiais', totals.materials],
    [totals.discount > 0, 'Desconto', -totals.discount],
  ].filter(([shown]) => shown);
  doc.ensure(lines.length * 5.5 + 26);
  const right = doc.margin + doc.width;
  const left = right - 78;
  for (const [, label, value] of lines) {
    doc.pdf.text(label, left + 3, doc.y + 4, { size: 10, fill: INK });
    doc.pdf.text(brl(value), right - 3, doc.y + 4, { size: 10, align: 'right', fill: INK });
    doc.space(5.5);
  }
  doc.space(1);
  doc.pdf.rect(left, doc.y, 78, 11, { fill: accent });
  doc.pdf.text('TOTAL', left + 3, doc.y + 7.2, { size: 11, bold: true, fill: '#ffffff' });
  doc.pdf.text(brl(totals.total), right - 3, doc.y + 7.5, { size: 14, bold: true, align: 'right', fill: '#ffffff' });
  doc.space(13);
  if (totals.deposit > 0) {
    const text = `Sinal ${brl(totals.deposit)}  |  Restante ${brl(totals.rest)}`;
    doc.pdf.text(text, right - 3, doc.y + 2.5, { size: 9.5, align: 'right', fill: INK });
    doc.space(5);
  }
}

function section(doc, title, text) {
  if (!text) return;
  doc.heading(title, 10.5);
  doc.text(text, { size: 9.5 });
}

function pixBlock(doc, charge) {
  if (!charge) return;
  const size = 34;
  const left = doc.margin + size + 10;
  const height = size + 6;
  doc.space(3);
  doc.ensure(height + 2);
  const top = doc.y;
  doc.pdf.rect(doc.margin, top, doc.width, height, { fill: PAPER });
  doc.pdf.rect(doc.margin + 3, top + 3, size, size, { fill: '#ffffff' });
  doc.pdf.qr(qrModules(charge.code), doc.margin + 5.5, top + 5.5, size - 5);
  doc.pdf.text(`Pix do ${charge.label}: ${brl(charge.amount)}`, left, top + 9, { size: 12, bold: true, fill: INK });
  // The copy and paste code goes in the text message: copied from a PDF it may lose spaces and stop working.
  const steps = [
    'Abra o app do banco, escolha Pix e leia este código.',
    'Antes de confirmar, confira o nome de quem recebe.',
  ];
  steps.forEach((line, i) => doc.pdf.text(line, left, top + 16 + i * 5, { size: 9.5, fill: INK }));
  doc.y = top + height + 2;
}

function signature(doc, lines, center = doc.margin + doc.width / 2) {
  doc.ensure(24);
  doc.space(14);
  doc.pdf.line(center - 42, doc.y, center + 42, doc.y, { stroke: INK });
  lines.filter(Boolean).forEach((line, i) => {
    const [text] = wrapText(line, 84, 9, i === 0);
    doc.pdf.text(text, center, doc.y + 4.5 + i * 4.3, { size: 9, bold: i === 0, align: 'center', fill: INK });
  });
  doc.space(5 + lines.length * 4.3);
}

/** `charge` comes from pixCharge(). Returns the bytes of the PDF. */
export function quotePdf(quote, business, charge) {
  const { doc, accent } = startDocument(
    business,
    'ORÇAMENTO',
    quote.number,
    `Este orçamento ${NOT_A_TAX_INVOICE} nem recibo de pagamento.`
  );
  clientBlock(doc, quote);
  if (quote.title) doc.text(quote.title, { size: 13, bold: true, fill: accent, gap: 3 });
  const itemsOf = kind => quote.items.filter(item => item.kind === kind);
  itemsTable(doc, 'Serviços', itemsOf('service'));
  itemsTable(doc, 'Materiais', itemsOf('material'));
  totalsBox(doc, accent, quoteTotals(quote));
  section(doc, 'Prazo', capitalize(schedule(quote)));
  section(doc, 'Forma de pagamento', quote.payment);
  section(doc, 'Observações', quote.notes);
  section(doc, 'Condições', business.terms);
  pixBlock(doc, charge);
  signature(doc, [
    quote.client.name,
    `De acordo com o orçamento nº ${quoteLabel(quote.number)}`,
    'Data: ____/____/________',
  ]);
  return doc.finish();
}

export function receiptPdf(receipt, business) {
  const { doc, accent } = startDocument(business, 'RECIBO', receipt.number, `Este recibo ${NOT_A_TAX_INVOICE}.`);
  const words = wrapText(amountInWords(receipt.amount), doc.width - 12, 10.5);
  const height = 17 + words.length * 5;
  doc.pdf.rect(doc.margin, doc.y, doc.width, height, { fill: PAPER });
  doc.pdf.rect(doc.margin, doc.y, 1.6, height, { fill: accent });
  doc.pdf.text(brl(receipt.amount), doc.margin + 6, doc.y + 11, { size: 22, bold: true, fill: accent });
  words.forEach((line, i) => doc.pdf.text(line, doc.margin + 6, doc.y + 18 + i * 5, { size: 10.5, fill: INK }));
  doc.space(height + 8);
  doc.text(receiptStatement(receipt), { size: 12, gap: 5 });
  doc.pairs([['Forma de pagamento', receipt.method]], { size: 11 });
  doc.space(2);
  doc.text(receiptBalance(receipt), { size: 11 });
  doc.space(6);
  doc.text(`${business.city && `${business.city}, `}${longDate(receipt.date)}.`, { size: 11 });
  signature(doc, [business.name || 'Assinatura de quem recebeu', business.document && `CPF/CNPJ ${business.document}`]);
  return doc.finish();
}

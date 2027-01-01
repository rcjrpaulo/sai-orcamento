import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { quoteFileName, quotePdf, receiptFileName, receiptPdf } from '../src/domain/documents.js';
import { quoteMessage, receiptBalance, receiptMessage, schedule } from '../src/domain/messages.js';
import { pixCharge } from '../src/domain/quotes.js';
import { qrModules } from '../src/core/qr.js';
import { business, quote, receipt } from './_quotes.js';

const latin = bytes => Buffer.from(bytes).toString('latin1');
/** Texts drawn in the PDF, in order. */
const texts = bytes => [...latin(bytes).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map(m => m[1].replace(/\\(.)/g, '$1'));
const pages = bytes => latin(bytes).match(/\/Type \/Page /g).length;
const withKey = business({
  pixKey: 'teste@example.com',
  document: '12.345',
  phone: '(81) 90000-0000',
  terms: 'Sem entulho.',
});

test('the quote PDF shows what was written and the worked out totals', () => {
  const full = quote({
    discount: { kind: 'amount', value: 49.6 },
    deposit: { kind: 'amount', value: 100 },
    startDate: '2027-01-08',
    endDate: '2027-01-09',
    deadline: '2 dias',
    payment: 'Pix',
    notes: 'Com garantia (90 dias)',
    client: { name: 'Ana', phone: '', document: '1', address: 'Rua A, 1' },
  });
  const bytes = quotePdf(full, withKey, pixCharge({ quote: full, business: withKey }));
  const found = texts(bytes);
  for (const text of [
    ...['Elétrica Teste', 'ORÇAMENTO', 'Nº 0012', 'Ana', '05/01/2027', '15/01/2027', 'Troca de tomadas'],
    ...['Serviços', 'Materiais', '2 pontos', 'R$ 24,90', 'R$ 99,60', 'R$ 250,00', '-R$ 49,60', 'R$ 300,00'],
    ...['Sinal R$ 100,00  |  Restante R$ 200,00', 'Início em 08/01/2027, término em 09/01/2027; 2 dias'],
    ...['Com garantia (90 dias)', 'Sem entulho.', 'Pix do sinal: R$ 100,00', 'De acordo com o orçamento nº 0012'],
    'Este orçamento não é nota fiscal nem recibo de pagamento.',
  ])
    assert.ok(found.includes(text), text);
  assert.ok(pages(bytes) <= 2);
});

test('the simplest quote leaves out everything that does not apply', () => {
  const only = quote({ title: '', items: quote().items.slice(0, 1) });
  const found = texts(quotePdf(only, business({ name: '', city: '' }), null)).join('\n');
  assert.match(found, /Prestador de serviço/);
  assert.doesNotMatch(found, /Pix|Desconto|Sinal|Materiais|Prazo|Condições|CPF|undefined|NaN/);
});

test('a long quote breaks the page and keeps all the items', () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ ...quote().items[0], description: `Item ${i + 1}` }));
  const bytes = quotePdf(quote({ items }), withKey, null);
  assert.ok(pages(bytes) >= 2);
  const found = texts(bytes);
  items.forEach(item => assert.ok(found.includes(item.description), item.description));
});

test('the logo enters when it is a JPEG and a damaged one is left out', () => {
  // Start of image + frame header (1 x 1, 3 channels), padded: enough for the PDF to read the size.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 1, 0, 1, 3, 0, 0, 0, 0, 0, 0]).toString('base64');
  assert.match(latin(quotePdf(quote(), business({ logo: jpeg }), null)), /DCTDecode/);
  const broken = business({ logo: '/9j/AAAA' });
  assert.equal(broken.logo, '/9j/AAAA');
  assert.doesNotMatch(latin(quotePdf(quote(), broken, null)), /DCTDecode/);
});

test('the QR Code read by another decoder is the Pix code of the message', () => {
  const { code } = pixCharge({ quote: quote(), business: withKey });
  const modules = qrModules(code);
  const [scale, side] = [4, (modules.length + 8) * 4];
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let i = 0; i < scale * scale; i++) {
        const at = (((y + 4) * scale + Math.floor(i / scale)) * side + (x + 4) * scale + (i % scale)) * 4;
        pixels.fill(0, at, at + 3);
      }
    })
  );
  assert.equal(jsQR(pixels, side, side).data, code);
  assert.ok(quoteMessage(quote(), withKey, { label: 'total', amount: 349.6, code }).includes(code));
});

test('the message for WhatsApp, whole', () => {
  const text = quoteMessage(
    quote({
      discount: { kind: 'amount', value: 49.6 },
      deposit: { kind: 'amount', value: 100 },
      payment: 'Pix',
      startDate: '2027-01-08',
    }),
    business(),
    null
  );
  assert.equal(
    text,
    `*Orçamento nº 0012* | Elétrica Teste
Troca de tomadas

Cliente: Ana

*Serviços*
- Tomada nova: 2 pontos x R$ 100,00 = R$ 200,00
- Visita: 1 visita x R$ 50,00 = R$ 50,00

*Materiais*
- Tomada 20A: 4 un x R$ 24,90 = R$ 99,60

Serviços: R$ 250,00
Materiais: R$ 99,60
Desconto: R$ 49,60
*Total: R$ 300,00*
Sinal: R$ 100,00 | Restante: R$ 200,00

Prazo: início em 08/01/2027
Pagamento: Pix
Válido até 15/01/2027

Para aprovar, responda "aprovado" nesta conversa. Este orçamento não é nota fiscal.`
  );
  const short = quoteMessage(quote({ title: '', items: quote().items.slice(0, 1) }), business({ name: '' }), null);
  assert.match(short, /^\*Orçamento nº 0012\*\n\nCliente: Ana/);
  assert.doesNotMatch(short, /Materiais|Prazo|Sinal|Pix|Serviços: /);
});

test('schedule joins only what was informed', () => {
  const when = changes => schedule({ startDate: '', endDate: '', deadline: '', ...changes });
  assert.equal(when({}), '');
  assert.equal(when({ deadline: '3 dias' }), '3 dias');
  assert.equal(when({ endDate: '2027-01-09', deadline: '3 dias' }), 'término em 09/01/2027; 3 dias');
});

test('the receipt says who paid, how much in words, for what and what is missing', () => {
  const part = receipt({ document: '123', quoteNumber: 12, remaining: 249.6 });
  const found = texts(receiptPdf(part, withKey)).join(' ');
  assert.match(found, /RECIBO Nº 0001/);
  assert.match(found, /R\$ 100,00 cem reais/);
  assert.match(found, /Recebi de Ana \(CPF\/CNPJ 123\) a quantia de R\$ 100,00 \(cem reais\), referente a: conserto\./);
  assert.match(found, /Falta receber R\$ 249,60 do orçamento nº 0012\./);
  assert.match(found, /Recife, 5 de janeiro de 2027\./);
  assert.match(found, /Este recibo não é nota fiscal\./);
  assert.match(texts(receiptPdf(receipt({ date: '2027-02-01' }), withKey)).join(' '), /1º de fevereiro de 2027/);
  const plain = texts(receiptPdf(receipt(), business({ name: '', city: '' }))).join(' ');
  assert.match(plain, /5 de janeiro de 2027\. Assinatura de quem recebeu/);
  assert.equal(receiptBalance(receipt()), '');
  assert.equal(receiptBalance(receipt({ quoteNumber: 12 })), 'Com este pagamento, o orçamento nº 0012 está quitado.');
  assert.equal(
    receiptMessage(receipt({ quoteNumber: 12 }), business()),
    `*Recibo nº 0001* | Elétrica Teste

Recebi de Ana a quantia de R$ 100,00 (cem reais), referente a: conserto.

Forma de pagamento: Pix
Data: 05/01/2027
Com este pagamento, o orçamento nº 0012 está quitado.

Este recibo não é nota fiscal.`
  );
  assert.match(receiptMessage(receipt({ method: '' }), business({ name: '' })), /^\*Recibo nº 0001\*\n[\s\S]+\n\nData/);
});

test('file names have no accent or space', () => {
  assert.equal(quoteFileName(quote({ client: { name: 'José da Silva' } })), 'orcamento-0012-jose-da-silva.pdf');
  assert.equal(receiptFileName(receipt({ payer: '../Ana' })), 'recibo-0001-ana.pdf');
});

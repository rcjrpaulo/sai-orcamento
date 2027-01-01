import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../src/domain/quotes.js';
import { TODAY, business, quote } from './_quotes.js';

const { quoteTotals, validityState, withStatus, pixCharge, pixKeyProblem, quoteErrors } = rules;
const percent = value => ({ kind: 'percent', value });
const amount = value => ({ kind: 'amount', value });

test('totals keep services and materials apart, with discount and deposit in order', () => {
  // 250.00 + 99.60 = 349.60; 10% = 34.96; 349.60 - 34.96 = 314.64; 30% of it = 94.392 -> 94.39; rest 220.25
  assert.deepEqual(quoteTotals(quote({ discount: percent(10), deposit: percent(30) })), {
    services: 250,
    materials: 99.6,
    subtotal: 349.6,
    discount: 34.96,
    total: 314.64,
    deposit: 94.39,
    rest: 220.25,
  });
  const fixed = quoteTotals(quote({ discount: amount(49.6), deposit: amount(100) }));
  assert.deepEqual([fixed.total, fixed.deposit, fixed.rest], [300, 100, 200]);
});

test('each line is rounded to cents before adding, as the document shows', () => {
  const line = (quantity, price) => ({ kind: 'service', description: 'x', unit: 'm', quantity, price });
  assert.equal(rules.lineTotal(line(2.5, 33.33)), 83.33); // 83.325 rounds up
  // 0.333 x 10.01 = 3.33333 -> 3.33; three lines = 9.99 (and not 10.00, the rounded sum of the raw values)
  assert.equal(quoteTotals(quote({ items: Array(3).fill(line(0.333, 10.01)) })).total, 9.99);
  assert.equal(rules.sumAmounts([0.1, 0.2]), 0.3);
});

test('discount and deposit never exceed what they apply to', () => {
  const totals = quoteTotals(quote({ discount: amount(1000), deposit: amount(10) }));
  assert.deepEqual([totals.discount, totals.total, totals.deposit, totals.rest], [349.6, 0, 0, 0]);
});

test('validity counts from the issue date and warns two days before', () => {
  const sent = quote({ status: 'sent' }); // 5 Jan + 10 days = 15 Jan
  assert.equal(rules.DEFAULT_VALIDITY_DAYS, 10);
  assert.equal(rules.validUntil(sent), '2027-01-15');
  const states = ['2027-01-12', '2027-01-13', '2027-01-15', '2027-01-16'].map(day => validityState(sent, day));
  assert.deepEqual(states, ['valid', 'expiring', 'expiring', 'expired']);
  for (const status of ['draft', 'approved', 'refused', 'done'])
    assert.equal(validityState(quote({ status }), '2027-03-01'), '');
});

test('a draft takes the date it leaves; later changes of status keep it', () => {
  const sent = withStatus(quote(), 'sent', '2027-01-09');
  assert.deepEqual([sent.status, sent.date], ['sent', '2027-01-09']);
  assert.equal(withStatus(sent, 'approved', '2027-01-11').date, '2027-01-09');
  assert.equal(withStatus(quote(), 'draft', '2027-01-09').date, TODAY);
  const again = rules.renewed(quote({ status: 'refused' }), '2027-02-01');
  assert.deepEqual([again.status, again.date], ['sent', '2027-02-01']);
});

test('a copy is an independent draft without the dates of the old job', () => {
  const original = quote({ status: 'done', startDate: '2027-01-06', endDate: '2027-01-07' });
  const copy = rules.duplicateQuote(original, { id: 'b', number: 13, today: '2027-02-01' });
  assert.deepEqual(
    [copy.id, copy.number, copy.date, copy.status, copy.startDate, copy.endDate],
    ['b', 13, '2027-02-01', 'draft', '', '']
  );
  copy.items[0].price = 1;
  assert.equal(original.items[0].price, 100);
});

test('tells what art. 40 of the consumer code asks for and is missing', () => {
  assert.deepEqual(rules.missingInfo(quote()), ['condições de pagamento', 'data de início', 'data de término']);
  const [, , material] = quote().items;
  const complete = { payment: 'Pix', startDate: TODAY, endDate: TODAY };
  assert.deepEqual(rules.missingInfo(quote(complete)), []);
  assert.deepEqual(rules.missingInfo(quote({ ...complete, items: [material] })), ['valor da mão de obra']);
});

test('the form refuses what would make a wrong document', () => {
  assert.deepEqual(quoteErrors(quote()), {});
  const empty = quoteErrors(quote({ client: { name: '' }, items: [] }));
  assert.deepEqual(Object.keys(empty), ['clientName', 'description']);
  assert.ok(quoteErrors(quote({ discount: amount(349.61) })).discountValue);
  assert.deepEqual(quoteErrors(quote({ discount: amount(349.6) })), {});
  assert.ok(quoteErrors(quote({ discount: percent(101) })).discountValue);
  // The deposit is compared with the total after the discount: 349.60 - 49.60 = 300.
  assert.ok(quoteErrors(quote({ discount: amount(49.6), deposit: amount(300.01) })).depositValue);
  assert.deepEqual(quoteErrors(quote({ discount: amount(49.6), deposit: amount(300) })), {});
  assert.ok(quoteErrors(quote({ startDate: '2027-01-08', endDate: '2027-01-07' })).endDate);
  assert.deepEqual(quoteErrors(quote({ startDate: '2027-01-08', endDate: '2027-01-08' })), {});
});

test('a cell phone typed as a Pix key without +55 is caught', () => {
  assert.equal(pixKeyProblem(''), '');
  assert.equal(pixKeyProblem('529.982.247-25'), ''); // well-known test number with valid check digits
  assert.match(pixKeyProblem('81900000000'), /\+55/);
  assert.match(pixKeyProblem('11111111111'), /\+55/);
  assert.equal(pixKeyProblem('+55 81 90000-0000'), '');
  assert.equal(pixKeyProblem('(81) 90000-0000'), '');
  assert.equal(pixKeyProblem('teste@example.com'), '');
  assert.match(pixKeyProblem('qualquer coisa'), /fora do padrão/);
});

test('the Pix charges the deposit, the total or the balance, whatever comes next', () => {
  const withKey = business({ pixKey: 'teste@example.com' });
  const charge = (changes, received) => pixCharge({ quote: quote(changes), business: withKey, received });
  const first = charge({ deposit: amount(100) });
  assert.deepEqual([first.label, first.amount], ['sinal', 100]);
  assert.match(first.code, /5406100\.00/); // field 54, 6 characters
  assert.match(first.code, /ORCAMENTO 0012/);
  const whole = charge({});
  assert.deepEqual([whole.label, whole.amount], ['total', 349.6]);
  assert.equal(charge({ deposit: percent(100) }).label, 'total');
  const rest = charge({ deposit: amount(100) }, 100);
  assert.deepEqual([rest.label, rest.amount], ['restante', 249.6]);
  assert.equal(charge({}, 349.6), null);
  assert.equal(charge({ status: 'refused' }), null);
  assert.equal(pixCharge({ quote: quote(), business: business() }), null);
  assert.equal(pixCharge({ quote: quote(), business: business({ pixKey: '81900000000' }) }), null);
});

test('units go to the plural from two up, and abbreviations do not change', () => {
  const text = (quantity, unit) => rules.quantityText({ quantity, unit });
  assert.equal(text(1.5, 'hora'), '1,5 hora');
  assert.equal(text(2, 'hora'), '2 horas');
  assert.equal(text(42.5, 'm²'), '42,5 m²');
});

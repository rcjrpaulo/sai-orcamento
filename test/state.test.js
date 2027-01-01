import test from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../src/domain/state.js';
import { addExample, hasExample, removeExample } from '../src/domain/example.js';
import { TODAY, quote, receipt } from './_quotes.js';

const { parseState } = store;
const EMPTY = parseState(null);
const contrastWithWhite = hex => {
  const light = [1, 3, 5]
    .map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2] + 0.05);
};

test('anything becomes a valid state', () => {
  assert.equal(EMPTY.business.validityDays, 10);
  assert.equal(EMPTY.draft, null);
  for (const raw of [undefined, 0, 'x', [], [1], { quotes: 'x', clients: 5, catalog: {}, receipts: null, draft: 3 }])
    assert.deepEqual(parseState(raw), EMPTY);
  const junk = { quotes: [null, 1, 'a', []], receipts: [{}, { amount: -5 }, { amount: '9' }], clients: [{}] };
  assert.deepEqual(parseState({ ...junk, catalog: [{ price: 2 }], business: 7, extra: 1 }), EMPTY);
});

test('a good record survives its neighbors, and wrong values fall back', () => {
  const state = parseState({
    quotes: [
      { id: '../x', number: 1e12, date: '2027-02-30', status: 'toString', client: 'x', items: 'x', validityDays: -1 },
      quote(),
    ],
  });
  const [bad, good] = state.quotes;
  assert.deepEqual(good, quote());
  assert.deepEqual([bad.id, bad.number, bad.date, bad.status], ['q-1', 13, '2000-01-01', 'draft']);
  assert.deepEqual([bad.client.name, bad.items, bad.validityDays], ['', [], 10]);
});

test('items: numbers out of range, unknown fields and lack of description', () => {
  const items = [
    { description: ' Fiação\u0000 ', kind: 'constructor', quantity: 'x', price: Infinity, unit: '', evil: 1 },
    { description: 'B', quantity: 1e9, price: -1, unit: 'm' },
    { description: 'C', quantity: 1.23456, price: 10.005 },
    { description: '   ' },
    7,
  ];
  assert.deepEqual(parseState({ quotes: [quote({ items })] }).quotes[0].items, [
    { kind: 'service', description: 'Fiação', unit: 'un', price: 0, quantity: 1 },
    { kind: 'service', description: 'B', unit: 'm', price: 0, quantity: 1 },
    { kind: 'service', description: 'C', unit: 'un', price: 10.01, quantity: 1.235 },
  ]);
  const many = Array(150).fill({ description: 'x' });
  assert.equal(parseState({ quotes: [quote({ items: many })] }).quotes[0].items.length, 100);
});

test('percentages stop at 100 and an unknown kind uses the one of the field', () => {
  const [q] = parseState({
    quotes: [quote({ discount: { kind: 'percent', value: 101 }, deposit: { kind: 'x', value: 50 } })],
  }).quotes;
  assert.deepEqual(
    [q.discount, q.deposit],
    [
      { kind: 'percent', value: 0 },
      { kind: 'percent', value: 50 },
    ]
  );
});

test('repeated ids are separated without losing a record', () => {
  const ids = parseState({ quotes: [quote(), quote(), quote({ id: 'q-1' }), quote({ id: '' })] }).quotes.map(q => q.id);
  assert.deepEqual(ids, ['a', 'q-2', 'q-1', 'q-3']);
});

test('a receipt of an erased quote stays, without the link', () => {
  const receipts = [receipt({ quoteId: 'a', quoteNumber: 12 }), receipt({ id: 'r2', quoteId: 'gone', quoteNumber: 3 })];
  const state = parseState({ quotes: [quote()], receipts });
  assert.deepEqual(
    state.receipts.map(r => [r.quoteId, r.quoteNumber]),
    [
      ['a', 12],
      ['', 3],
    ]
  );
  const odd = parseState({ receipts: [{ amount: 5, kind: 'x', date: 'x', method: 3, quoteNumber: 1.5 }] }).receipts[0];
  assert.deepEqual(
    [odd.id, odd.number, odd.kind, odd.date, odd.method, odd.quoteNumber],
    ['r-1', 1, 'single', '2000-01-01', '3', 0]
  );
});

test('numbers never go back, even after the last document is erased', () => {
  assert.equal(parseState({ lastQuote: 30, quotes: [quote()] }).lastQuote, 30);
  assert.equal(parseState({ lastQuote: 3, quotes: [quote()] }).lastQuote, 12);
  assert.equal(parseState({ lastReceipt: 'x', receipts: [receipt({ number: 8 })] }).lastReceipt, 8);
});

test('reading what was written changes nothing', () => {
  const state = parseState({
    business: { name: 'E', logo: '/9j/AAAA', color: 'green', terms: 'a\nb' },
    clients: [{ id: 'c1', name: 'Ana' }],
    catalog: [{ id: 's1', description: 'Visita', price: 50 }],
    quotes: [quote()],
    receipts: [receipt({ quoteId: 'a' })],
    draft: quote({ id: '' }),
  });
  assert.deepEqual(parseState(JSON.parse(JSON.stringify(state))), state);
  assert.equal(state.draft.id, '');
});

// What version 1.0.0 stores. Do not edit: when the format changes, this test must still pass.
test('opens the format stored by version 1.0.0', () => {
  const stored = `{"business":{"name":"E","phone":"","document":"","city":"Recife","pixKey":"","logo":"","color":"wine",
    "payment":"Pix","terms":"","validityDays":15},"clients":[{"id":"c1","name":"Ana","phone":"","document":"","address":""}],
    "catalog":[{"id":"s1","kind":"material","description":"Fio","unit":"m","price":3.5}],"quotes":[{"id":"a","number":4,
    "date":"2027-01-05","status":"approved","client":{"name":"Ana","phone":"","document":"","address":""},"title":"T",
    "items":[{"kind":"material","description":"Fio","unit":"m","price":3.5,"quantity":10}],"discount":{"kind":"amount","value":5},
    "deposit":{"kind":"percent","value":50},"startDate":"2027-01-06","endDate":"","deadline":"","validityDays":15,
    "payment":"Pix","notes":""}],"receipts":[{"id":"r1","number":2,"date":"2027-01-06","kind":"deposit","payer":"Ana",
    "document":"","amount":15,"reference":"sinal","method":"Pix","quoteId":"a","quoteNumber":4,"remaining":15}],
    "lastQuote":4,"lastReceipt":2,"draft":null}`;
  assert.deepEqual(parseState(JSON.parse(stored)), JSON.parse(stored));
});

test('the logo only enters as a small JPEG', () => {
  const logo = value => parseState({ business: { logo: value } }).business.logo;
  assert.equal(logo('/9j/4AAQ=='), '/9j/4AAQ==');
  for (const bad of ['iVBORw0', '/9j/<svg>', 'javascript:alert(1)', 5, '/9j/' + 'A'.repeat(store.MAX_LOGO_LENGTH)])
    assert.equal(logo(bad), '');
});

test('white text is readable on every document color', () => {
  for (const [name, hex] of Object.values(store.COLORS)) assert.ok(contrastWithWhite(hex) >= 4.5, name);
});

test('clients and items are remembered once and updated by name', () => {
  const clients = [];
  store.rememberClient(clients, { name: 'José', phone: '1', document: '', address: 'Rua A' }, 'c1');
  store.rememberClient(clients, { name: 'JOSE', phone: '2', document: '', address: '' }, 'c2');
  assert.deepEqual(clients, [{ id: 'c1', name: 'José', phone: '2', document: '', address: 'Rua A' }]);
  const catalog = [];
  const item = { kind: 'service', description: 'Visita', unit: 'un', price: 50, quantity: 3 };
  store.rememberItem(catalog, item, 's1');
  store.rememberItem(catalog, { ...item, price: 60 }, 's2');
  store.rememberItem(catalog, { ...item, kind: 'material' }, 's3');
  assert.deepEqual(
    catalog.map(i => [i.id, i.kind, i.price]),
    [
      ['s1', 'service', 60],
      ['s3', 'material', 50],
    ]
  );
  assert.equal('quantity' in catalog[0], false);
  assert.deepEqual(
    [{ n: 'b' }, { n: 'Á' }].sort(store.byText('n')).map(x => x.n),
    ['Á', 'b']
  );
});

test('the example enters once and leaves without a trace', () => {
  const state = parseState(null);
  addExample(state, TODAY);
  addExample(state, TODAY);
  assert.equal(state.quotes.length, 1);
  const valid = parseState(state);
  assert.ok(hasExample(valid));
  valid.receipts.push(receipt({ quoteId: valid.quotes[0].id, number: 1 }));
  const used = parseState(valid);
  removeExample(used);
  assert.deepEqual(parseState(used), EMPTY);
});

test('the example does not touch real data or its numbers', () => {
  const state = parseState({ business: { name: 'Meu' }, quotes: [quote()], receipts: [receipt()] });
  addExample(state, TODAY);
  const next = parseState(state);
  assert.equal(next.business.name, 'Meu');
  assert.equal(next.quotes[1].number, 13);
  next.quotes.push(quote({ id: 'real', number: 14 }));
  const kept = parseState(next);
  removeExample(kept);
  assert.deepEqual(
    kept.quotes.map(q => q.id),
    ['a', 'real']
  );
  assert.deepEqual([kept.receipts.length, kept.lastQuote, kept.business.name], [1, 14, 'Meu']);
});

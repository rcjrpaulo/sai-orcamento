import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceipt, quoteBalance, receiptErrors, settleReceipt } from '../src/domain/receipts.js';
import { monthSummary, openBalances, shiftMonth } from '../src/domain/summary.js';
import { TODAY, quote, receipt } from './_quotes.js';

const withDeposit = quote({ deposit: { kind: 'amount', value: 100 } }); // total 349.60
const paid = amount => receipt({ quoteId: 'a', amount });

test('deposit, then balance, then nothing left', () => {
  const first = createReceipt({ quote: withDeposit, wanted: 'deposit', today: TODAY });
  assert.deepEqual([first.kind, first.amount, first.payer], ['deposit', 100, 'Ana']);
  assert.equal(first.reference, 'sinal do orçamento nº 0012 (Troca de tomadas)');
  const settled = settleReceipt(first, { quote: withDeposit, receipts: [] });
  assert.deepEqual([settled.kind, settled.remaining], ['deposit', 249.6]);

  const receipts = [paid(100), receipt({ id: 'x', amount: 999 })]; // the other receipt is not of this quote
  assert.deepEqual(quoteBalance(withDeposit, receipts), { received: 100, balance: 249.6 });
  const last = createReceipt({ quote: withDeposit, receipts, wanted: 'deposit', today: TODAY });
  assert.deepEqual([last.kind, last.amount], ['rest', 249.6]);
  assert.deepEqual(
    [
      settleReceipt(last, { quote: withDeposit, receipts }).kind,
      settleReceipt(last, { quote: withDeposit, receipts }).remaining,
    ],
    ['rest', 0]
  );
  // The quote got cheaper after the payment: the balance does not become negative.
  assert.equal(quoteBalance(withDeposit, [paid(500)]).balance, 0);
});

test('the kind follows the amount the person confirmed', () => {
  const whole = createReceipt({ quote: quote({ title: '' }), today: TODAY });
  assert.deepEqual([whole.kind, whole.amount], ['full', 349.6]);
  assert.equal(whole.reference, 'valor total do orçamento nº 0012 (serviços e materiais)');
  const part = settleReceipt({ ...whole, amount: 49.6 }, { quote: quote(), receipts: [] });
  assert.deepEqual([part.kind, part.remaining], ['partial', 300]);
  assert.equal(part.reference, 'parcela do orçamento nº 0012 (serviços e materiais)');
  const deposit = createReceipt({ quote: withDeposit, wanted: 'deposit', today: TODAY });
  const all = settleReceipt({ ...deposit, amount: 349.6 }, { quote: withDeposit, receipts: [] });
  assert.deepEqual([all.kind, all.reference.split(' do ')[0]], ['full', 'valor total']);
  const own = settleReceipt({ ...whole, amount: 10, reference: 'obra' }, { quote: quote(), receipts: [] });
  assert.equal(own.reference, 'obra');
});

test('a receipt without a quote stands alone', () => {
  const alone = createReceipt({ today: TODAY });
  assert.deepEqual([alone.kind, alone.amount, alone.payer, alone.quoteId], ['single', 0, '', '']);
  const settled = settleReceipt({ ...alone, kind: 'rest', amount: 5 }, {});
  assert.deepEqual([settled.kind, settled.remaining], ['single', 0]);
});

test('a receipt needs payer, amount, reason and date, and cannot exceed the balance', () => {
  const errors = receiptErrors({ payer: '', amount: null, reference: '', date: '' });
  assert.deepEqual(Object.keys(errors), ['payer', 'amount', 'reference', 'date']);
  assert.deepEqual(receiptErrors(receipt()), {});
  assert.deepEqual(receiptErrors(receipt({ amount: 249.6 }), 249.6), {});
  assert.match(receiptErrors(receipt({ amount: 249.61 }), 249.6).amount, /faltam só R\$ 249,60/);
});

test('month: rate over the quotes sent in it, received by the date of the receipt', () => {
  const quotes = [
    quote({ id: '1', status: 'approved' }), // 349.60
    quote({ id: '2', status: 'done', date: '2027-01-31' }), // 349.60
    quote({ id: '3', status: 'refused' }),
    quote({ id: '4', status: 'draft' }),
    quote({ id: '5', status: 'approved', date: '2026-12-31' }),
  ];
  const receipts = [
    receipt({ quoteId: '1', amount: 100 }),
    receipt({ quoteId: '5', amount: 349.6, date: '2027-01-02' }),
    receipt({ amount: 50, date: '2027-02-01' }),
  ];
  // sent: 1, 2, 3; approved: 1, 2 -> 66.7%; 2 x 349.60 = 699.20; received 100 + 349.60 = 449.60
  assert.deepEqual(monthSummary({ quotes, receipts }, '2027-01'), {
    sent: 3,
    approved: 2,
    rate: 67,
    approvedValue: 699.2,
    received: 449.6,
  });
  assert.equal(monthSummary({ quotes: [], receipts: [] }, '2027-01').rate, null);
  // To receive: 349.60 - 100 = 249.60 from quote 1 and everything from quote 2; quote 5 is settled.
  assert.deepEqual(
    openBalances({ quotes: [...quotes].reverse(), receipts }).map(({ quote: q, balance }) => [q.id, balance]),
    [
      ['1', 249.6],
      ['2', 349.6],
    ]
  );
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
});

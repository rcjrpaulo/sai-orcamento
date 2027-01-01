// Records shared by the product tests.
import { createQuote } from '../src/domain/quotes.js';
import { parseState } from '../src/domain/state.js';

export const TODAY = '2027-01-05';
export const business = (changes = {}) =>
  parseState({ business: { name: 'Elétrica Teste', city: 'Recife', ...changes } }).business;

/** Services 250.00 (2 x 100 + 1 x 50), materials 99.60 (4 x 24.90): 349.60 in all. */
export const quote = (changes = {}) => ({
  ...createQuote({ business: business(), today: TODAY }),
  id: 'a',
  number: 12,
  client: { name: 'Ana', phone: '(81) 90000-0000', document: '', address: '' },
  title: 'Troca de tomadas',
  items: [
    { kind: 'service', description: 'Tomada nova', quantity: 2, unit: 'ponto', price: 100 },
    { kind: 'service', description: 'Visita', quantity: 1, unit: 'visita', price: 50 },
    { kind: 'material', description: 'Tomada 20A', quantity: 4, unit: 'un', price: 24.9 },
  ],
  ...changes,
});
export const receipt = (changes = {}) => ({
  id: 'r1',
  number: 1,
  date: TODAY,
  kind: 'single',
  payer: 'Ana',
  document: '',
  amount: 100,
  reference: 'conserto',
  method: 'Pix',
  quoteId: '',
  quoteNumber: 0,
  remaining: 0,
  ...changes,
});

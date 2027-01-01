// Fictitious data for "Ver com um exemplo". Phones and addresses do not exist; example.com belongs to nobody.
import { addDays } from '../core/dates.js';
import { createQuote, withStatus } from './quotes.js';

const PREFIX = 'exemplo-';
export const EXAMPLE_BUSINESS = 'Pinturas Boa Mão (exemplo)';
export const isExample = ({ id }) => id.startsWith(PREFIX);
export const hasExample = state => [...state.quotes, ...state.clients, ...state.catalog].some(isExample);

const business = {
  name: EXAMPLE_BUSINESS,
  phone: '(11) 90000-0000',
  city: 'São Paulo',
  pixKey: 'pinturas@example.com',
  color: 'rust',
  payment: 'Pix, dinheiro ou cartão de débito',
  terms: 'Móveis afastados pelo cliente antes do início. Serviço extra só com novo orçamento aprovado.',
};
const client = { name: 'Cliente Exemplo', phone: '(11) 90000-0001', document: '', address: 'Rua Inventada, 100' };
const items = [
  { kind: 'service', description: 'Pintura de parede, duas demãos', quantity: 42.5, unit: 'm²', price: 24.9 },
  { kind: 'service', description: 'Reparo de trinca com massa', quantity: 3, unit: 'un', price: 45 },
  { kind: 'material', description: 'Tinta acrílica fosca 18 litros', quantity: 1, unit: 'lata', price: 389.9 },
  { kind: 'material', description: 'Massa corrida', quantity: 2, unit: 'lata', price: 62.5 },
];

/** Changes the state. The data of the business is only filled when the person has not written theirs yet. */
export function addExample(state, today) {
  if (hasExample(state)) return;
  if (!state.business.name) Object.assign(state.business, business);
  state.clients.push({ id: `${PREFIX}cliente`, ...client });
  items.forEach(({ quantity: _, ...item }, i) => state.catalog.push({ id: `${PREFIX}item-${i + 1}`, ...item }));
  const quote = {
    ...createQuote({ business: state.business, today }),
    id: `${PREFIX}orcamento`,
    client,
    title: 'Pintura da sala e do corredor',
    items,
    discount: { kind: 'percent', value: 5 },
    deposit: { kind: 'percent', value: 30 },
    startDate: addDays(today, 7),
    endDate: addDays(today, 10),
  };
  state.quotes.push(withStatus(quote, 'sent', today));
}

/** Gives back the numbers the example took, as long as no real document came after it. */
function lastNumber(last, removed) {
  const numbers = new Set(removed.map(record => record.number));
  while (numbers.has(last)) last--;
  return last;
}

export function removeExample(state) {
  const quotes = state.quotes.filter(isExample);
  const receipts = state.receipts.filter(receipt => quotes.some(quote => quote.id === receipt.quoteId));
  state.lastQuote = lastNumber(state.lastQuote, quotes);
  state.lastReceipt = lastNumber(state.lastReceipt, receipts);
  for (const key of ['quotes', 'clients', 'catalog']) state[key] = state[key].filter(record => !isExample(record));
  state.receipts = state.receipts.filter(receipt => !receipts.includes(receipt));
  if (state.business.name === EXAMPLE_BUSINESS) state.business = { logo: state.business.logo };
}

// What is stored on the device. parseState() is the only way in: old version, damaged file or tampered backup.
import { isIsoDate } from '../core/dates.js';
import { round } from '../core/money.js';
import { cleanNumber, cleanText, searchable } from '../core/text.js';
import { DEFAULT_VALIDITY_DAYS, KINDS, STATUS } from './quotes.js';
import { RECEIPT_KINDS } from './receipts.js';

export const LIMITS = { quotes: 10 };
export const LIMITS_TEXT =
  'A versão gratuita guarda até 10 orçamentos. A completa não tem limite. Recibos, clientes e catálogo são livres nas duas.';

export const MAX_PRICE = 1_000_000;
export const MAX_QUANTITY = 10_000;
export const MAX_ITEMS = 100;
export const MAX_VALIDITY = 365;
/** About 60 kB of image: localStorage gives an app around 5 MB in total. */
export const MAX_LOGO_LENGTH = 80_000;
const MAX_NUMBER = 999_999;
const OLDEST = '2000-01-01';

/** Colors of the document. All of them keep white text readable (contrast above 4.5). */
export const COLORS = {
  graphite: ['Grafite', '#2f2e2a'],
  rust: ['Ferrugem', '#9a4311'],
  blue: ['Azul', '#1f4e79'],
  green: ['Verde', '#1f6b45'],
  wine: ['Vinho', '#7c2340'],
  purple: ['Roxo', '#553a86'],
};

const list = value => (Array.isArray(value) ? value : []);
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const oneOf = (value, options, fallback) =>
  typeof value === 'string' && Object.hasOwn(options, value) ? value : fallback;
const isoOr = (value, fallback) => (isIsoDate(value) ? value : fallback);
const identifier = value => (typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value) ? value : '');
const wholeNumber = (value, max) => (Number.isInteger(value) && value >= 1 && value <= max ? value : 0);
const amount = (value, max) => round(cleanNumber(value, { max }));

/** Every record leaves with its own id; a repeated or broken one gets another instead of losing the record. */
function withIds(records, prefix) {
  const seen = new Set(records.map(record => record.id).filter(Boolean));
  const used = new Set();
  let counter = 0;
  return records.map(record => {
    let { id } = record;
    while (!id || used.has(id)) {
      const candidate = `${prefix}-${++counter}`;
      if (!seen.has(candidate)) id = candidate;
    }
    used.add(id);
    return { ...record, id };
  });
}

const parseLogo = value =>
  typeof value === 'string' && value.length <= MAX_LOGO_LENGTH && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value
    : '';

const parseValidity = value => wholeNumber(value, MAX_VALIDITY) || DEFAULT_VALIDITY_DAYS;

const parseBusiness = raw => ({
  name: cleanText(raw?.name, 80),
  phone: cleanText(raw?.phone, 20),
  document: cleanText(raw?.document, 20),
  city: cleanText(raw?.city, 60),
  pixKey: cleanText(raw?.pixKey, 77),
  logo: parseLogo(raw?.logo),
  color: oneOf(raw?.color, COLORS, 'graphite'),
  payment: cleanText(raw?.payment, 300, { multiline: true }),
  terms: cleanText(raw?.terms, 1000, { multiline: true }),
  validityDays: parseValidity(raw?.validityDays),
});

const parsePerson = raw => ({
  name: cleanText(raw?.name, 100),
  phone: cleanText(raw?.phone, 20),
  document: cleanText(raw?.document, 20),
  address: cleanText(raw?.address, 200),
});

const parseService = raw => ({
  kind: oneOf(raw.kind, KINDS, 'service'),
  description: cleanText(raw.description, 200),
  unit: cleanText(raw.unit, 12) || 'un',
  price: amount(raw.price, MAX_PRICE),
});

const parseItem = raw => ({
  ...parseService(raw),
  quantity: round(cleanNumber(raw.quantity, { max: MAX_QUANTITY, fallback: 1 }), 3),
});

const described = ({ description }) => Boolean(description);

const parsePortion = (raw, fallbackKind) => {
  const kind = oneOf(raw?.kind, { amount: 1, percent: 1 }, fallbackKind);
  return { kind, value: amount(raw?.value, kind === 'percent' ? 100 : MAX_PRICE * MAX_QUANTITY) };
};

const parseQuote = raw => ({
  id: identifier(raw.id),
  number: wholeNumber(raw.number, MAX_NUMBER),
  date: isoOr(raw.date, OLDEST),
  status: oneOf(raw.status, STATUS, 'draft'),
  client: parsePerson(raw.client),
  title: cleanText(raw.title, 120),
  items: list(raw.items).filter(isRecord).map(parseItem).filter(described).slice(0, MAX_ITEMS),
  discount: parsePortion(raw.discount, 'amount'),
  deposit: parsePortion(raw.deposit, 'percent'),
  startDate: isoOr(raw.startDate, ''),
  endDate: isoOr(raw.endDate, ''),
  deadline: cleanText(raw.deadline, 120),
  validityDays: parseValidity(raw.validityDays),
  payment: cleanText(raw.payment, 300, { multiline: true }),
  notes: cleanText(raw.notes, 1000, { multiline: true }),
});

const parseReceipt = quoteIds => raw => ({
  id: identifier(raw.id),
  number: wholeNumber(raw.number, MAX_NUMBER),
  date: isoOr(raw.date, OLDEST),
  kind: oneOf(raw.kind, RECEIPT_KINDS, 'single'),
  payer: cleanText(raw.payer, 100),
  document: cleanText(raw.document, 20),
  amount: amount(raw.amount, MAX_PRICE * MAX_QUANTITY),
  reference: cleanText(raw.reference, 400),
  method: cleanText(raw.method, 40),
  quoteId: quoteIds.has(raw.quoteId) ? raw.quoteId : '',
  quoteNumber: wholeNumber(raw.quoteNumber, MAX_NUMBER),
  remaining: amount(raw.remaining, MAX_PRICE * MAX_QUANTITY),
});

/** Records without a usable number continue the sequence. */
function withNumbers(records, last) {
  let highest = Math.max(last, ...records.map(record => record.number));
  const numbered = records.map(record => (record.number ? record : { ...record, number: ++highest }));
  return { numbered, highest };
}

export function parseState(raw) {
  const records = name => list(raw?.[name]).filter(isRecord);
  const quotes = withNumbers(withIds(records('quotes').map(parseQuote), 'q'), wholeNumber(raw?.lastQuote, MAX_NUMBER));
  const quoteIds = new Set(quotes.numbered.map(quote => quote.id));
  const receipts = withNumbers(
    withIds(
      records('receipts')
        .map(parseReceipt(quoteIds))
        .filter(receipt => receipt.amount > 0),
      'r'
    ),
    wholeNumber(raw?.lastReceipt, MAX_NUMBER)
  );
  const clients = records('clients').map(record => ({ id: identifier(record.id), ...parsePerson(record) }));
  const catalog = records('catalog').map(record => ({ id: identifier(record.id), ...parseService(record) }));
  return {
    business: parseBusiness(raw?.business),
    clients: withIds(
      clients.filter(client => client.name),
      'c'
    ),
    catalog: withIds(catalog.filter(described), 's'),
    quotes: quotes.numbered,
    receipts: receipts.numbered,
    // The highest number ever used: erasing the last document must not give its number to another.
    lastQuote: quotes.highest,
    lastReceipt: receipts.highest,
    draft: isRecord(raw?.draft) ? parseQuote(raw.draft) : null,
  };
}

const sameText = (a, b) => searchable(a) === searchable(b);

/** Keeps the client for next time. The same name updates the record, without erasing what was left blank now. */
export function rememberClient(clients, client, id) {
  const known = clients.find(other => sameText(other.name, client.name));
  if (!known) return void clients.push({ id, ...client });
  for (const key of ['phone', 'document', 'address']) if (client[key]) known[key] = client[key];
}

export function rememberItem(catalog, { kind, description, unit, price }, id) {
  const known = catalog.find(other => other.kind === kind && sameText(other.description, description));
  if (known) Object.assign(known, { unit, price });
  else catalog.push({ id, kind, description, unit, price });
}

export const byText = key => (a, b) => searchable(a[key]).localeCompare(searchable(b[key]));

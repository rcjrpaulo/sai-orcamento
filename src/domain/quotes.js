// Rules of a quote: totals, validity, status and what may be charged by Pix.
import { addDays, diffDays } from '../core/dates.js';
import { plain, round } from '../core/money.js';
import { isPixKey, normalizePixKey, pixCode } from '../core/pix.js';

export const STATUS = {
  draft: 'Rascunho',
  sent: 'Enviado',
  approved: 'Aprovado',
  refused: 'Recusado',
  done: 'Concluído',
};
export const KINDS = { service: 'Serviço', material: 'Material' };
export const UNITS = [
  'un',
  'm²',
  'm',
  'm³',
  'hora',
  'diária',
  'visita',
  'ponto',
  'kg',
  'litro',
  'saco',
  'lata',
  'caixa',
];
const PLURAL = {
  hora: 'horas',
  diária: 'diárias',
  visita: 'visitas',
  ponto: 'pontos',
  litro: 'litros',
  saco: 'sacos',
  lata: 'latas',
  caixa: 'caixas',
};
/** "1,5 hora", "2 horas", "3 m²": in Portuguese the plural starts at two. */
export const quantityText = ({ quantity, unit }) => `${plain(quantity)} ${(quantity >= 2 && PLURAL[unit]) || unit}`;
/** Consumer Defense Code, art. 40, § 1: 10 days unless something else is agreed. */
export const DEFAULT_VALIDITY_DAYS = 10;
const WARN_DAYS = 2;

export const emptyClient = () => ({ name: '', phone: '', document: '', address: '' });

export const createQuote = ({ business, today }) => ({
  id: '',
  number: 0,
  date: today,
  status: 'draft',
  client: emptyClient(),
  title: '',
  items: [],
  discount: { kind: 'amount', value: 0 },
  deposit: { kind: 'percent', value: 0 },
  startDate: '',
  endDate: '',
  deadline: '',
  validityDays: business.validityDays,
  payment: business.payment,
  notes: '',
});

/** Adds in whole cents, so that 0.1 + 0.2 never shows up in a document. */
export const sumAmounts = amounts => amounts.reduce((sum, value) => sum + Math.round(round(value) * 100), 0) / 100;

export const lineTotal = ({ quantity, price }) => round(quantity * price);

/** Fixed amount or percentage of `base`, never more than it. */
const portion = ({ kind, value }, base) => Math.min(base, round(kind === 'percent' ? (base * value) / 100 : value));

export function quoteTotals({ items, discount, deposit }) {
  const sumOf = kind => sumAmounts(items.filter(item => item.kind === kind).map(lineTotal));
  const services = sumOf('service');
  const materials = sumOf('material');
  const subtotal = sumAmounts([services, materials]);
  const discounted = portion(discount, subtotal);
  const total = round(subtotal - discounted);
  const down = portion(deposit, total);
  return { services, materials, subtotal, discount: discounted, total, deposit: down, rest: round(total - down) };
}

export const quoteLabel = number => String(number).padStart(4, '0');
export const validUntil = ({ date, validityDays }) => addDays(date, validityDays);

/** '' (not waiting for an answer), 'valid', 'expiring' (two days or less) or 'expired'. */
export function validityState(quote, today) {
  if (quote.status !== 'sent') return '';
  const left = diffDays(today, validUntil(quote));
  if (left < 0) return 'expired';
  return left <= WARN_DAYS ? 'expiring' : 'valid';
}

/** The validity counts from the day the client receives the quote, so a draft takes the date it leaves. */
export const withStatus = (quote, status, today) => ({
  ...quote,
  status,
  date: quote.status === 'draft' && status !== 'draft' ? today : quote.date,
});
export const renewed = (quote, today) => ({ ...quote, status: 'sent', date: today });

/** New draft with the same content. The dates of the work belong to the previous job. */
export const duplicateQuote = (quote, { id, number, today }) => ({
  ...structuredCopy(quote),
  id,
  number,
  date: today,
  status: 'draft',
  startDate: '',
  endDate: '',
});
const structuredCopy = quote => JSON.parse(JSON.stringify(quote));

/** What art. 40 of the Consumer Defense Code asks for and this quote does not have yet. */
export function missingInfo(quote) {
  return [
    [quote.items.some(item => item.kind === 'service'), 'valor da mão de obra'],
    [quote.payment, 'condições de pagamento'],
    [quote.startDate, 'data de início'],
    [quote.endDate, 'data de término'],
  ]
    .filter(([present]) => !present)
    .map(([, label]) => label);
}

/** Problems of the form, by field. Returns {} when the quote can be saved. */
export function quoteErrors({ client, items, discount, deposit, startDate, endDate }) {
  const errors = {};
  const subtotal = sumAmounts(items.map(lineTotal));
  const total = quoteTotals({ items, discount, deposit: { kind: 'amount', value: 0 } }).total;
  const tooMuch = ({ kind, value }, limit) => value > (kind === 'percent' ? 100 : limit);
  if (!client.name) errors.clientName = 'Informe o nome do cliente.';
  if (!items.length) errors.description = 'Inclua pelo menos um serviço ou material.';
  else if (tooMuch(discount, subtotal)) errors.discountValue = 'O desconto é maior que o valor dos itens.';
  else if (tooMuch(deposit, total)) errors.depositValue = 'O sinal é maior que o total.';
  if (startDate && endDate && endDate < startDate) errors.endDate = 'O término está antes do início.';
  return errors;
}

const isCpf = digits => {
  const check = size => {
    const sum = [...digits.slice(0, size)].reduce((total, digit, i) => total + digit * (size + 1 - i), 0);
    return ((sum * 10) % 11) % 10;
  };
  return !/^(\d)\1{10}$/.test(digits) && check(9) === +digits[9] && check(10) === +digits[10];
};

/** Message about the key, or ''. Eleven digits that are not a CPF are almost always a cell phone without "+55". */
export function pixKeyProblem(key) {
  if (!key) return '';
  const value = normalizePixKey(key);
  if (/^\d{11}$/.test(value) && !isCpf(value))
    return 'Este número não é um CPF válido. Se a chave é o celular, escreva com +55 na frente.';
  return isPixKey(key) ? '' : 'Chave Pix fora do padrão. Use CPF, CNPJ, e-mail, celular com +55 ou chave aleatória.';
}

/**
 * What the QR Code of the quote charges: the balance once something was paid, otherwise the deposit or the total.
 * Returns null when there is nothing to charge or no usable key.
 */
export function pixCharge({ quote, business, received = 0 }) {
  const { total, deposit, rest } = quoteTotals(quote);
  if (!business.pixKey || pixKeyProblem(business.pixKey) || quote.status === 'refused') return null;
  const [label, amount] =
    received > 0
      ? ['restante', round(total - received)]
      : deposit > 0 && rest > 0
        ? ['sinal', deposit]
        : ['total', total];
  if (amount <= 0) return null;
  const code = pixCode({
    key: business.pixKey,
    name: business.name,
    city: business.city,
    amount,
    message: `Orcamento ${quoteLabel(quote.number)}`,
  });
  return { label, amount, code };
}

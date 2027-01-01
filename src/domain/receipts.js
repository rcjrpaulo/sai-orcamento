// Rules of a receipt: what it pays and how much is still missing in the quote.
import { brl, round } from '../core/money.js';
import { quoteLabel, quoteTotals, sumAmounts } from './quotes.js';

export const RECEIPT_KINDS = {
  deposit: 'Sinal',
  partial: 'Parcela',
  rest: 'Restante',
  full: 'Valor total',
  single: 'Avulso',
};
export const METHODS = ['Pix', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito', 'Transferência', 'Cheque'];

export const receivedFor = (quoteId, receipts) =>
  sumAmounts(receipts.filter(receipt => receipt.quoteId === quoteId).map(receipt => receipt.amount));

/** received: already paid; balance: still to pay (never negative, even if the quote got cheaper after the payment). */
export function quoteBalance(quote, receipts) {
  const received = receivedFor(quote.id, receipts);
  return { received, balance: Math.max(0, round(quoteTotals(quote).total - received)) };
}

const describe = { deposit: 'sinal', rest: 'restante', full: 'valor total' };

/** Receipt ready to be checked by the person. `wanted` is 'deposit' or 'rest'; without a quote it is a single one. */
export function createReceipt({ quote, receipts = [], wanted = 'rest', today }) {
  const base = { id: '', number: 0, date: today, method: METHODS[0], quoteId: '', quoteNumber: 0, remaining: 0 };
  if (!quote) return { ...base, kind: 'single', payer: '', document: '', amount: 0, reference: '' };
  const { received, balance } = quoteBalance(quote, receipts);
  const { deposit } = quoteTotals(quote);
  const isDeposit = wanted === 'deposit' && deposit > 0 && received === 0;
  const kind = isDeposit ? 'deposit' : received > 0 ? 'rest' : 'full';
  const subject = quote.title || 'serviços e materiais';
  return {
    ...base,
    kind,
    payer: quote.client.name,
    document: quote.client.document,
    amount: isDeposit ? deposit : balance,
    reference: `${describe[kind]} do orçamento nº ${quoteLabel(quote.number)} (${subject})`,
    quoteId: quote.id,
    quoteNumber: quote.number,
  };
}

/** Kind and balance follow the amount the person confirmed, so the receipt never says "total" for a part. */
export function settleReceipt(receipt, { quote, receipts }) {
  if (!quote) return { ...receipt, kind: 'single', remaining: 0 };
  const { received, balance } = quoteBalance(quote, receipts);
  const remaining = Math.max(0, round(balance - receipt.amount));
  const closing = received > 0 ? 'rest' : 'full';
  const part = receipt.kind === 'deposit' ? 'deposit' : 'partial';
  const kind = remaining === 0 ? closing : part;
  // A text the app wrote is corrected along with the kind; a text the person wrote stays.
  const reference = receipt.reference.replace(
    /^(sinal|restante|valor total)(?= do orçamento nº)/,
    describe[kind] ?? 'parcela'
  );
  return { ...receipt, kind, remaining, reference };
}

export function receiptErrors({ payer, amount, reference, date }, balance = Infinity) {
  const errors = {};
  if (!payer) errors.payer = 'Informe quem pagou.';
  if (!(amount > 0)) errors.amount = 'Informe o valor recebido.';
  else if (round(amount) > balance) errors.amount = `Neste orçamento faltam só ${brl(balance)}.`;
  if (!reference) errors.reference = 'Informe a que se refere o pagamento.';
  if (!date) errors.date = 'Informe a data do pagamento.';
  return errors;
}

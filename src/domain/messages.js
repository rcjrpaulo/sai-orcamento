// Text versions, ready for WhatsApp (asterisks are its bold).
import { brDate } from '../core/dates.js';
import { brl, plain } from '../core/money.js';
import { lineTotal, quoteLabel, quoteTotals, validUntil } from './quotes.js';
import { amountInWords } from './words.js';

export const NOT_A_TAX_INVOICE = 'não é nota fiscal';

const itemLine = item =>
  `- ${item.description}: ${plain(item.quantity)} ${item.unit} x ${brl(item.price)} = ${brl(lineTotal(item))}`;
const block = (title, lines) => (lines.length ? [`*${title}*`, ...lines].join('\n') : '');
const join = (blocks, glue = '\n\n') => blocks.filter(Boolean).join(glue);

/** "de 05/01/2027 a 08/01/2027 (3 dias úteis)", with whatever was informed. */
export function schedule({ startDate, endDate, deadline }) {
  const start = startDate && `início em ${brDate(startDate)}`;
  const end = endDate && `término em ${brDate(endDate)}`;
  return join([join([start, end], ', '), deadline], '; ');
}

export function quoteMessage(quote, business, charge) {
  const totals = quoteTotals(quote);
  const itemsOf = kind => quote.items.filter(item => item.kind === kind).map(itemLine);
  const when = schedule(quote);
  const both = totals.services > 0 && totals.materials > 0;
  const values = [
    both && `Serviços: ${brl(totals.services)}`,
    both && `Materiais: ${brl(totals.materials)}`,
    totals.discount > 0 && `Desconto: ${brl(totals.discount)}`,
    `*Total: ${brl(totals.total)}*`,
    totals.deposit > 0 && `Sinal: ${brl(totals.deposit)} | Restante: ${brl(totals.rest)}`,
  ];
  return join([
    join([`*Orçamento nº ${quoteLabel(quote.number)}*${business.name && ` | ${business.name}`}`, quote.title], '\n'),
    `Cliente: ${quote.client.name}`,
    block('Serviços', itemsOf('service')),
    block('Materiais', itemsOf('material')),
    join(values, '\n'),
    join(
      [
        when && `Prazo: ${when}`,
        quote.payment && `Pagamento: ${quote.payment}`,
        `Válido até ${brDate(validUntil(quote))}`,
      ],
      '\n'
    ),
    quote.notes,
    charge && `Pix do ${charge.label} (${brl(charge.amount)}), copia e cola:\n${charge.code}`,
    `Para aprovar, responda "aprovado" nesta conversa. Este orçamento ${NOT_A_TAX_INVOICE}.`,
  ]);
}

/** "Recebi de Ana, CPF..., a quantia de R$ 10,00 (dez reais), referente a ..." */
export const receiptStatement = ({ payer, document, amount, reference }) =>
  `Recebi de ${payer}${document && ` (CPF/CNPJ ${document})`} a quantia de ${brl(amount)} (${amountInWords(amount)}), referente a: ${reference}.`;

/** What the payment leaves behind in the quote; empty for a receipt without a quote. */
export function receiptBalance({ quoteNumber, remaining }) {
  if (!quoteNumber) return '';
  const quote = `orçamento nº ${quoteLabel(quoteNumber)}`;
  return remaining > 0
    ? `Falta receber ${brl(remaining)} do ${quote}.`
    : `Com este pagamento, o ${quote} está quitado.`;
}

export const receiptMessage = (receipt, business) =>
  join([
    `*Recibo nº ${quoteLabel(receipt.number)}*${business.name && ` | ${business.name}`}`,
    receiptStatement(receipt),
    join(
      [
        receipt.method && `Forma de pagamento: ${receipt.method}`,
        `Data: ${brDate(receipt.date)}`,
        receiptBalance(receipt),
      ],
      '\n'
    ),
    `Este recibo ${NOT_A_TAX_INVOICE}.`,
  ]);

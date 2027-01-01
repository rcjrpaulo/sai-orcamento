// Month at a glance.
import { addMonths } from '../core/dates.js';
import { quoteTotals, sumAmounts } from './quotes.js';
import { quoteBalance } from './receipts.js';

const wasApproved = ({ status }) => status === 'approved' || status === 'done';

/**
 * month: "2027-01". Sent, approved and the rate follow the quotes sent in that month, whenever the answer came:
 * mixing months would allow a rate above 100%. Received follows the date of the receipts.
 */
export function monthSummary({ quotes, receipts }, month) {
  const sent = quotes.filter(quote => quote.status !== 'draft' && quote.date.startsWith(month));
  const approved = sent.filter(wasApproved);
  return {
    sent: sent.length,
    approved: approved.length,
    rate: sent.length ? Math.round((approved.length / sent.length) * 100) : null,
    approvedValue: sumAmounts(approved.map(quote => quoteTotals(quote).total)),
    received: sumAmounts(receipts.filter(receipt => receipt.date.startsWith(month)).map(receipt => receipt.amount)),
  };
}

/** Approved quotes that still have something to receive, from any month, oldest first. */
export const openBalances = ({ quotes, receipts }) =>
  quotes
    .filter(wasApproved)
    .map(quote => ({ quote, balance: quoteBalance(quote, receipts).balance }))
    .filter(({ balance }) => balance > 0)
    .sort((a, b) => a.quote.date.localeCompare(b.quote.date));

export const shiftMonth = (month, count) => addMonths(`${month}-01`, count).slice(0, 7);

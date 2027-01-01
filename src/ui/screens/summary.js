// "Resumo": the month in numbers and who still has to pay.
import { h } from '../kit/dom.js';
import { linkButton } from '../kit/widgets.js';
import { localIso, monthName } from '../../core/dates.js';
import { brl } from '../../core/money.js';
import { quoteLabel, sumAmounts } from '../../domain/quotes.js';
import { monthSummary, openBalances, shiftMonth } from '../../domain/summary.js';

const figure = (label, value, hint) =>
  h('div', { class: 'figure' }, h('dt', null, label), h('dd', null, value), hint && h('dd', { class: 'hint' }, hint));

const isMonth = text => /^20\d{2}-(0[1-9]|1[0-2])$/.test(text);

export function summaryScreen(context) {
  const state = context.store.get();
  const current = localIso().slice(0, 7);
  const month = isMonth(context.param) ? context.param : current;
  const summary = monthSummary(state, month);
  const open = openBalances(state);
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Resumo'),
    h(
      'div',
      { class: 'month' },
      linkButton('‹', `#/resumo/${shiftMonth(month, -1)}`, { 'aria-label': 'Mês anterior' }),
      h('h2', null, monthName(month)),
      month < current
        ? linkButton('›', `#/resumo/${shiftMonth(month, 1)}`, { 'aria-label': 'Próximo mês' })
        : h('span', { class: 'month-end' })
    ),
    h(
      'dl',
      { class: 'figures' },
      figure('Enviados', summary.sent),
      figure('Aprovados', summary.approved, summary.rate === null ? '' : `${summary.rate}% dos enviados`),
      figure('Valor aprovado', brl(summary.approvedValue)),
      figure('Recebido', brl(summary.received), 'pelos recibos do mês')
    ),
    h(
      'p',
      { class: 'hint' },
      'Aprovados e taxa contam os orçamentos enviados neste mês, mesmo que a resposta venha depois.'
    ),
    h(
      'section',
      { class: 'card' },
      h('h2', null, 'A receber'),
      h('p', { class: 'total' }, brl(sumAmounts(open.map(({ balance }) => balance)))),
      open.length
        ? h(
            'ul',
            { class: 'list rows' },
            open.map(({ quote, balance }) =>
              h(
                'li',
                null,
                h(
                  'a',
                  { class: 'row', href: `#/orcamento/${quote.id}` },
                  h(
                    'span',
                    { class: 'row-main' },
                    h('strong', null, quote.client.name),
                    h('span', null, `Nº ${quoteLabel(quote.number)}`)
                  ),
                  h('strong', { class: 'number' }, brl(balance))
                )
              )
            )
          )
        : h(
            'p',
            { class: 'hint' },
            'Nada em aberto. Aqui entram os orçamentos aprovados, de qualquer mês, sem recibo do valor inteiro.'
          )
    )
  );
}

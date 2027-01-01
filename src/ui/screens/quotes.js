// First screen: the quotes, with what is about to expire on top.
import { h, replace } from '../kit/dom.js';
import { limitNotice } from '../kit/app.js';
import { button, confirmDialog, emptyState, linkButton } from '../kit/widgets.js';
import { brDate, localIso } from '../../core/dates.js';
import { brl } from '../../core/money.js';
import { searchable } from '../../core/text.js';
import { addExample, hasExample, removeExample } from '../../domain/example.js';
import { STATUS, quoteLabel, quoteTotals, validUntil, validityState } from '../../domain/quotes.js';
import { LIMITS_TEXT } from '../../domain/state.js';
import { save, statusBadge } from './shared.js';

const VALIDITY = {
  expiring: quote => `Vence em ${brDate(validUntil(quote))}`,
  expired: quote => `Venceu em ${brDate(validUntil(quote))}`,
};

const quoteRow = (quote, today) => {
  const validity = VALIDITY[validityState(quote, today)];
  return h(
    'li',
    null,
    h(
      'a',
      { class: 'row', href: `#/orcamento/${quote.id}` },
      h(
        'span',
        { class: 'row-main' },
        h('strong', null, quote.client.name || 'Sem cliente'),
        h('span', null, quote.title)
      ),
      h('strong', { class: 'number' }, brl(quoteTotals(quote).total)),
      h('span', { class: 'row-note' }, `Nº ${quoteLabel(quote.number)} · ${brDate(quote.date)}`),
      h(
        'span',
        { class: 'row-end' },
        validity && h('span', { class: 'late' }, validity(quote)),
        statusBadge(quote.status)
      )
    )
  );
};

function firstSteps(context, example) {
  return emptyState(
    'Seu primeiro orçamento sai em um minuto',
    'Escolha o cliente, inclua os serviços e materiais e mande o PDF pelo WhatsApp. O app soma tudo.',
    h(
      'div',
      { class: 'actions center' },
      linkButton('Fazer orçamento', '#/editar/novo', { kind: 'primary' }),
      button('Ver com um exemplo', example)
    )
  );
}

function attention(quotes, today) {
  const count = state => quotes.filter(quote => validityState(quote, today) === state).length;
  const expiring = count('expiring');
  const expired = count('expired');
  if (!expiring && !expired) return null;
  const parts = [
    expiring && `${expiring} vencendo em até 2 dias`,
    expired && `${expired} ${expired === 1 ? 'vencido' : 'vencidos'} sem resposta`,
  ];
  return h(
    'p',
    { class: 'notice', role: 'note' },
    `Orçamentos enviados: ${parts.filter(Boolean).join(' e ')}. Vale chamar o cliente.`
  );
}

/** List with the filter by status and the search, redrawn by itself so that typing does not lose the focus. */
function browser(quotes, today) {
  const list = h('div', { 'aria-live': 'polite' });
  const filters = h('div', { class: 'chips', role: 'group', 'aria-label': 'Situação' });
  const search = h('input', {
    type: 'search',
    id: 'search',
    maxlength: 100,
    autocomplete: 'off',
    oninput: () => draw(),
  });
  let status = '';
  const draw = () => {
    const wanted = searchable(search.value.trim());
    const text = quote => searchable(`${quote.client.name} ${quote.title} ${quoteLabel(quote.number)}`);
    const found = quotes.filter(quote => (!status || quote.status === status) && text(quote).includes(wanted));
    replace(
      filters,
      [['', 'Todos'], ...Object.entries(STATUS)]
        .filter(([key]) => !key || key === status || quotes.some(quote => quote.status === key))
        .map(([key, label]) =>
          h(
            'button',
            {
              type: 'button',
              class: 'chip',
              'aria-pressed': String(key === status),
              onclick: () => {
                status = key;
                draw();
              },
            },
            label
          )
        )
    );
    replace(
      list,
      found.length
        ? h(
            'ul',
            { class: 'list rows' },
            found.map(quote => quoteRow(quote, today))
          )
        : h('p', { class: 'hint' }, 'Nenhum orçamento com esse filtro.')
    );
  };
  draw();
  return [
    h('div', { class: 'field' }, h('label', { for: 'search' }, 'Buscar cliente, serviço ou número'), search),
    filters,
    list,
  ];
}

export function quotesScreen(context) {
  const { store, plan } = context;
  const state = store.get();
  const today = localIso();
  const quotes = [...state.quotes].sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number);
  const example = () =>
    save(context, next => addExample(next, today), 'Exemplo criado. Toque nele para ver.') && context.render();
  const clearExample = async () => {
    const agreed = await confirmDialog({
      title: 'Apagar o exemplo?',
      text: 'Sai tudo o que o exemplo criou, com os recibos feitos nele. O que é seu continua.',
      confirmLabel: 'Apagar exemplo',
      danger: true,
    });
    if (agreed && save(context, removeExample, 'Exemplo apagado.')) context.render();
  };
  const canAdd = plan.canAdd('quotes', quotes.length);
  return h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'title-row' },
      h('h1', null, 'Orçamentos'),
      quotes.length > 0 && canAdd && linkButton('Novo orçamento', '#/editar/novo', { kind: 'primary' })
    ),
    !canAdd && limitNotice(context, LIMITS_TEXT),
    !state.business.name &&
      h(
        'p',
        { class: 'notice', role: 'note' },
        'Para o documento sair com seu nome, telefone e Pix, ',
        h('a', { href: '#/negocio' }, 'preencha os dados do seu negócio'),
        '. É uma vez só.'
      ),
    attention(quotes, today),
    quotes.length ? browser(quotes, today) : firstSteps(context, example),
    hasExample(state) && h('p', { class: 'actions' }, button('Apagar exemplo', clearExample))
  );
}

// New quote or changes in an existing one. What is typed is kept in state.draft, so leaving the app loses nothing.
import { h, replace } from '../kit/dom.js';
import { limitNotice } from '../kit/app.js';
import { button, field, readForm, showErrors } from '../kit/widgets.js';
import { localIso } from '../../core/dates.js';
import { brl } from '../../core/money.js';
import { newId } from '../../core/text.js';
import { createQuote, quoteErrors, quoteLabel, quoteTotals } from '../../domain/quotes.js';
import { LIMITS_TEXT, MAX_VALIDITY, byText, rememberClient, rememberItem } from '../../domain/state.js';
import { itemsEditor } from './quote-items.js';
import { backLink, notFound, save, suggestions } from './shared.js';

const clientFields = client => [
  field({ label: 'Nome do cliente', name: 'clientName', value: client.name, maxlength: 100 }),
  field({ label: 'WhatsApp do cliente', name: 'clientPhone', kind: 'tel', value: client.phone, hint: 'Com DDD.' }),
  h(
    'details',
    { class: 'more', open: Boolean(client.document || client.address) },
    h('summary', null, 'Endereço e documento (opcional)'),
    field({ label: 'Endereço do serviço', name: 'clientAddress', value: client.address }),
    field({ label: 'CPF ou CNPJ', name: 'clientDocument', value: client.document, maxlength: 20 })
  ),
];

const PORTIONS = [
  ['amount', 'R$'],
  ['percent', '%'],
];
const portionFields = (label, name, { kind, value }, hint) =>
  h(
    'div',
    { class: 'grid portion' },
    field({ label, name: `${name}Value`, kind: kind === 'percent' ? 'number' : 'money', value, hint }),
    field({ label: `${label} em`, name: `${name}Kind`, kind: 'select', value: kind, options: PORTIONS })
  );

const conditionFields = quote => [
  portionFields('Desconto', 'discount', quote.discount, ''),
  portionFields('Sinal', 'deposit', quote.deposit, 'O que o cliente paga para fechar. Deixe 0 se não houver.'),
  h(
    'div',
    { class: 'grid' },
    field({ label: 'Início', name: 'startDate', kind: 'date', value: quote.startDate }),
    field({ label: 'Término', name: 'endDate', kind: 'date', value: quote.endDate })
  ),
  field({
    label: 'Prazo de execução (opcional)',
    name: 'deadline',
    value: quote.deadline,
    maxlength: 120,
    placeholder: '3 dias úteis depois da aprovação',
  }),
  field({ label: 'Validade do orçamento, em dias', name: 'validityDays', kind: 'integer', value: quote.validityDays }),
  field({ label: 'Formas de pagamento', name: 'payment', kind: 'multiline', value: quote.payment, maxlength: 300 }),
  field({ label: 'Observações', name: 'notes', kind: 'multiline', value: quote.notes }),
];

/** Copies what is in the fields to the quote. A number being typed wrong keeps the previous one. */
function applyFields(quote, values) {
  quote.client = {
    name: values.clientName,
    phone: values.clientPhone,
    document: values.clientDocument,
    address: values.clientAddress,
  };
  for (const key of ['title', 'startDate', 'endDate', 'deadline', 'payment', 'notes']) quote[key] = values[key];
  for (const name of ['discount', 'deposit'])
    quote[name] = { kind: values[`${name}Kind`], value: Math.max(0, values[`${name}Value`] ?? quote[name].value) };
  if (values.validityDays) quote.validityDays = values.validityDays;
}

function numberErrors({ discountValue, depositValue, validityDays }) {
  const errors = {};
  if (discountValue === null || discountValue < 0) errors.discountValue = 'Informe um número. Exemplo: 50,00';
  if (depositValue === null || depositValue < 0) errors.depositValue = 'Informe um número. Exemplo: 30';
  if (validityDays === null || validityDays < 1 || validityDays > MAX_VALIDITY)
    errors.validityDays = `Informe de 1 a ${MAX_VALIDITY} dias.`;
  return errors;
}

/** Puts the quote in the state and remembers its client and items. */
function store(state, quote, id) {
  const at = state.quotes.findIndex(other => other.id === id);
  if (at < 0) state.quotes.push({ ...quote, id, number: state.lastQuote + 1 });
  else state.quotes[at] = quote;
  rememberClient(state.clients, quote.client, newId());
  quote.items.forEach(item => rememberItem(state.catalog, item, newId()));
  state.draft = null;
}

const EDIT_NOTICE = {
  sent: 'Este orçamento já foi enviado. Se mudar algo, mande de novo ao cliente.',
  approved: 'Este orçamento já foi aprovado. Depois disso, mudança só vale se for combinada com o cliente.',
  done: 'Este serviço está concluído. Mudar o orçamento muda também o que falta receber.',
};

function editor(context, quote, resumed) {
  const { clients, catalog } = context.store.get();
  const totals = h('p', { class: 'running-total', 'aria-live': 'polite' });
  const client = h('div', null, clientFields(quote.client));
  const conditions = h('div', null, conditionFields(quote));
  const title = h(
    'div',
    null,
    field({
      label: 'Serviço em poucas palavras',
      name: 'title',
      value: quote.title,
      maxlength: 120,
      placeholder: 'Pintura da sala',
    })
  );
  const typed = () => ({ ...readForm(client), ...readForm(title), ...readForm(conditions) });
  const sync = () => {
    applyFields(quote, typed());
    const { total, deposit } = quoteTotals(quote);
    replace(totals, 'Total ', h('strong', null, brl(total)), deposit > 0 && `Sinal ${brl(deposit)}`);
    save(context, state => (state.draft = quote));
  };
  const items = itemsEditor({ items: quote.items, catalog, onchange: sync });

  const finish = () => {
    if (!items.flush()) return;
    const values = typed();
    applyFields(quote, values);
    const errors = { ...quoteErrors(quote), ...numberErrors(values) };
    // From the last block to the first, so that the focus ends on the first mistake of the screen.
    const valid = [showErrors(conditions, errors), items.showErrors(errors), showErrors(client, errors)];
    if (valid.includes(false)) return;
    const id = quote.id || newId();
    if (save(context, state => store(state, quote, id), 'Orçamento guardado.')) context.go(`orcamento/${id}`);
  };
  const discard = () => save(context, state => (state.draft = null)) && context.render();

  const pickClient = picked => {
    replace(client, clientFields(picked));
    sync();
  };
  const people = [...clients].sort(byText('name')).map(person => [person.name, person]);
  const screen = h(
    'div',
    null,
    resumed &&
      h(
        'div',
        { class: 'notice', role: 'note' },
        h('p', null, 'Continuando de onde você parou.'),
        button('Recomeçar', discard)
      ),
    EDIT_NOTICE[quote.status] && h('p', { class: 'notice', role: 'note' }, EDIT_NOTICE[quote.status]),
    h(
      'section',
      { class: 'card' },
      h('h2', null, 'Cliente'),
      suggestions('Toque para usar um cliente guardado', people, pickClient),
      client,
      title
    ),
    h('section', { class: 'card' }, h('h2', null, 'Serviços e materiais'), items.element),
    h('section', { class: 'card' }, h('h2', null, 'Condições'), conditions),
    h('div', { class: 'save-bar' }, totals, button('Guardar orçamento', finish, { kind: 'primary' }))
  );
  screen.addEventListener('change', event => {
    sync();
    // The unit of the value changed: redraw it as money or as percentage.
    const { name } = event.target;
    if (!/Kind$/.test(name)) return;
    replace(conditions, conditionFields(quote));
    conditions.querySelector(`[name=${name}]`).focus();
  });
  const { total } = quoteTotals(quote);
  replace(totals, 'Total ', h('strong', null, brl(total)));
  return screen;
}

export function quoteFormScreen(context) {
  const {
    param,
    plan,
    store: { get },
  } = context;
  const { quotes, draft, business } = get();
  const isNew = param === 'novo';
  const existing = quotes.find(({ id }) => id === param);
  if (!isNew && !existing) return notFound('Orçamento', '#/');
  const resumed = draft?.id === (isNew ? '' : param);
  const source = resumed ? draft : (existing ?? createQuote({ business, today: localIso() }));
  const heading = isNew ? 'Novo orçamento' : `Editar nº ${quoteLabel(existing.number)}`;
  const blocked = isNew && !plan.canAdd('quotes', quotes.length);
  return h(
    'div',
    { class: 'screen' },
    backLink(isNew ? '#/' : `#/orcamento/${param}`, 'Voltar'),
    h('h1', null, heading),
    blocked ? limitNotice(context, LIMITS_TEXT) : editor(context, structuredClone(source), resumed)
  );
}

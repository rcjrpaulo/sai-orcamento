// Items of the quote being edited: list, form to include and suggestions of the catalog.
import { h, replace } from '../kit/dom.js';
import { button, field, form, readForm, showErrors } from '../kit/widgets.js';
import { brl, plain, round } from '../../core/money.js';
import { KINDS, UNITS, lineTotal, quantityText } from '../../domain/quotes.js';
import { MAX_ITEMS, MAX_PRICE, MAX_QUANTITY, byText } from '../../domain/state.js';
import { suggestions } from './shared.js';

const BLANK = { kind: 'service', description: '', quantity: 1, unit: 'un', price: '' };

export const unitOptions = current => [...new Set([...UNITS, current])].map(unit => [unit, unit]);

export function priceError(price) {
  if (price === null || price < 0) return 'Informe o preço. Exemplo: 24,90';
  return price > MAX_PRICE ? `O preço vai até ${brl(MAX_PRICE)}.` : '';
}

function itemErrors({ description, quantity, price }) {
  const errors = { price: priceError(price) };
  if (!description) errors.description = 'Descreva o serviço ou material.';
  if (quantity === null || round(quantity, 3) <= 0) errors.quantity = 'Informe a quantidade. Exemplo: 2,5';
  else if (quantity > MAX_QUANTITY) errors.quantity = `A quantidade vai até ${plain(MAX_QUANTITY)}.`;
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

const itemForm = ({ item, isNew, choices, onpick, onsubmit, oncancel }) =>
  form(
    { class: 'item-form', onsubmit },
    h('h3', null, isNew ? 'Incluir item' : 'Alterar item'),
    isNew && suggestions('Toque para usar do catálogo', choices, onpick),
    field({ label: 'Tipo', name: 'kind', kind: 'select', value: item.kind, options: Object.entries(KINDS) }),
    field({ label: 'Descrição', name: 'description', value: item.description }),
    h(
      'div',
      { class: 'grid three' },
      field({ label: 'Quantidade', name: 'quantity', kind: 'number', value: item.quantity }),
      field({ label: 'Unidade', name: 'unit', kind: 'select', value: item.unit, options: unitOptions(item.unit) }),
      field({ label: 'Preço por unidade', name: 'price', kind: 'money', value: item.price, placeholder: '24,90' })
    ),
    h(
      'div',
      { class: 'actions' },
      button(isNew ? 'Incluir' : 'Guardar item', null, { type: 'submit' }),
      !isNew && button('Cancelar', oncancel)
    )
  );

const itemRow = (item, { onedit, onremove }) =>
  h(
    'li',
    null,
    h(
      'span',
      { class: 'row-main' },
      h('span', null, item.description),
      h('span', { class: 'hint' }, `${KINDS[item.kind]} · ${quantityText(item)} x ${brl(item.price)}`)
    ),
    h('strong', { class: 'number' }, brl(lineTotal(item))),
    h(
      'span',
      { class: 'row-actions' },
      button('Alterar', onedit, { kind: 'small', 'aria-label': `Alterar ${item.description}` }),
      button('Tirar', onremove, { kind: 'small', 'aria-label': `Tirar ${item.description}` })
    )
  );

/**
 * `items` is changed in place and `onchange` is called after each change. flush() includes what was typed and not
 * included yet, and returns false when it has a mistake.
 */
export function itemsEditor({ items, catalog, onchange }) {
  const list = h('div', { 'aria-live': 'polite' });
  const entry = h('div');
  const choices = [...catalog]
    .sort(byText('description'))
    .map(item => [`${item.description} · ${brl(item.price)}`, item]);
  let editing = -1;
  let current;

  const openForm = (item = BLANK, index = -1) => {
    editing = index;
    const onpick = picked => {
      openForm({ ...picked, quantity: 1 });
      current.querySelector('[name=quantity]').select();
    };
    current = itemForm({ item, isNew: index < 0, choices, onpick, onsubmit: include, oncancel: () => openForm() });
    replace(entry, current);
  };
  const refresh = () => {
    openForm();
    drawList();
    onchange();
  };
  const include = values => {
    const errors = itemErrors(values);
    if (editing < 0 && items.length >= MAX_ITEMS) errors.description = `Cada orçamento tem até ${MAX_ITEMS} itens.`;
    if (!showErrors(current, errors)) return false;
    const at = editing < 0 ? items.length : editing;
    items[at] = { ...values, quantity: round(values.quantity, 3), price: round(values.price) };
    refresh();
    return true;
  };
  const row = (item, index) =>
    itemRow(item, {
      onedit: () => {
        openForm(item, index);
        current.querySelector('[name=description]').focus();
      },
      onremove: () => {
        items.splice(index, 1);
        refresh();
      },
    });
  const drawList = () =>
    replace(
      list,
      items.length
        ? h('ul', { class: 'list items' }, items.map(row))
        : h('p', { class: 'hint' }, 'Nenhum item ainda. Inclua o primeiro abaixo.')
    );

  drawList();
  openForm();
  return {
    element: h('div', null, list, entry),
    flush() {
      const values = readForm(current);
      return !values.description || include(values);
    },
    showErrors: errors => showErrors(current, errors),
  };
}

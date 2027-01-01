// Clients and catalog of services and materials.
import { h } from '../kit/dom.js';
import { button, confirmDialog, field, form, linkButton, showErrors } from '../kit/widgets.js';
import { brl, round } from '../../core/money.js';
import { newId } from '../../core/text.js';
import { KINDS } from '../../domain/quotes.js';
import { byText } from '../../domain/state.js';
import { priceError, unitOptions } from './quote-items.js';
import { backLink, notFound, save } from './shared.js';

const clientRow = client =>
  h(
    'li',
    null,
    h(
      'a',
      { class: 'row', href: `#/cliente/${client.id}` },
      h('span', { class: 'row-main' }, h('strong', null, client.name), h('span', null, client.phone || client.address))
    )
  );

const catalogRow = item =>
  h(
    'li',
    null,
    h(
      'a',
      { class: 'row', href: `#/item/${item.id}` },
      h('span', { class: 'row-main' }, h('strong', null, item.description), h('span', null, KINDS[item.kind])),
      h('strong', { class: 'number' }, `${brl(item.price)} / ${item.unit}`)
    )
  );

const section = (title, rows, empty, link) =>
  h(
    'section',
    { class: 'card' },
    h(
      'div',
      { class: 'title-row' },
      h('h2', null, title),
      linkButton('Incluir', link, { 'aria-label': `Incluir em ${title}` })
    ),
    rows.length ? h('ul', { class: 'list rows' }, rows) : h('p', { class: 'hint' }, empty)
  );

export function recordsScreen(context) {
  const { business, clients, catalog } = context.store.get();
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Cadastros'),
    h(
      'section',
      { class: 'card' },
      h(
        'div',
        { class: 'title-row' },
        h('h2', null, 'Meu negócio'),
        linkButton(business.name ? 'Alterar' : 'Preencher', '#/negocio', {
          'aria-label': `${business.name ? 'Alterar' : 'Preencher'} meu negócio`,
        })
      ),
      h('p', { class: 'hint' }, business.name || 'Nome, telefone, Pix, logo e cor que saem em todos os documentos.')
    ),
    section(
      'Clientes',
      [...clients].sort(byText('name')).map(clientRow),
      'Quem entra em um orçamento aparece aqui sozinho.',
      '#/cliente/novo'
    ),
    section(
      'Serviços e materiais',
      [...catalog].sort(byText('description')).map(catalogRow),
      'O que você usa em um orçamento aparece aqui com o último preço.',
      '#/item/novo'
    )
  );
}

/** Screen that creates or changes one record of a list of the state. */
function recordScreen(context, { list, what, names, fields, errors, clean = values => values }) {
  const { param, store } = context;
  const isNew = param === 'novo';
  const record = store.get()[list].find(({ id }) => id === param);
  if (!isNew && !record) return notFound(what, '#/cadastros');
  const submit = (values, element) => {
    if (!showErrors(element, errors(values))) return;
    const change = state => {
      if (isNew) state[list].push({ id: newId(), ...clean(values) });
      else
        Object.assign(
          state[list].find(({ id }) => id === param),
          clean(values)
        );
    };
    if (save(context, change, `${what} guardado.`)) context.go('cadastros');
  };
  const remove = async () => {
    const agreed = await confirmDialog({
      title: `Apagar ${names(record)}?`,
      text: 'Sai só do cadastro. Os orçamentos já feitos não mudam.',
      confirmLabel: 'Apagar',
      danger: true,
    });
    const change = state => (state[list] = state[list].filter(({ id }) => id !== param));
    if (agreed && save(context, change, `${what} apagado.`)) context.go('cadastros');
  };
  return h(
    'div',
    { class: 'screen' },
    backLink('#/cadastros', 'Cadastros'),
    h('h1', null, isNew ? `${what} novo` : names(record)),
    form(
      { class: 'card', onsubmit: submit },
      fields(record ?? {}),
      h(
        'div',
        { class: 'actions' },
        button('Guardar', null, { kind: 'primary', type: 'submit' }),
        !isNew && button('Apagar', remove, { kind: 'danger' })
      )
    )
  );
}

export const clientScreen = context =>
  recordScreen(context, {
    list: 'clients',
    what: 'Cliente',
    names: client => client.name,
    errors: ({ name }) => (name ? {} : { name: 'Informe o nome.' }),
    fields: ({ name, phone, document, address }) => [
      field({ label: 'Nome', name: 'name', value: name, maxlength: 100 }),
      field({ label: 'WhatsApp, com DDD', name: 'phone', kind: 'tel', value: phone }),
      field({ label: 'CPF ou CNPJ (opcional)', name: 'document', value: document, maxlength: 20 }),
      field({ label: 'Endereço (opcional)', name: 'address', value: address }),
    ],
  });

export const catalogScreen = context =>
  recordScreen(context, {
    list: 'catalog',
    what: 'Item',
    names: item => item.description,
    clean: values => ({ ...values, price: round(values.price) }),
    errors: ({ description, price }) => ({
      ...(!description && { description: 'Descreva o serviço ou material.' }),
      ...(priceError(price) && { price: priceError(price) }),
    }),
    fields: ({ kind = 'service', description, unit = 'un', price }) => [
      field({ label: 'Tipo', name: 'kind', kind: 'select', value: kind, options: Object.entries(KINDS) }),
      field({ label: 'Descrição', name: 'description', value: description }),
      h(
        'div',
        { class: 'grid' },
        field({ label: 'Unidade', name: 'unit', kind: 'select', value: unit, options: unitOptions(unit) }),
        field({ label: 'Preço por unidade', name: 'price', kind: 'money', value: price, placeholder: '24,90' })
      ),
    ],
  });

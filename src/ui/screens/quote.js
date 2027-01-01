// One quote: how the client sees it, its status, sending and payments.
import { h } from '../kit/dom.js';
import { saveFile, shareFile, whatsappLink } from '../kit/files.js';
import { button, confirmDialog, linkButton, qrImage, toast } from '../kit/widgets.js';
import { brDate, localIso } from '../../core/dates.js';
import { brl } from '../../core/money.js';
import { newId } from '../../core/text.js';
import { quoteFileName, quotePdf } from '../../domain/documents.js';
import { quoteMessage, schedule } from '../../domain/messages.js';
import {
  KINDS,
  STATUS,
  duplicateQuote,
  lineTotal,
  missingInfo,
  pixCharge,
  quantityText,
  quoteLabel,
  quoteTotals,
  renewed,
  validUntil,
  validityState,
  withStatus,
} from '../../domain/quotes.js';
import { RECEIPT_KINDS, quoteBalance } from '../../domain/receipts.js';
import { backLink, notFound, save, sharedMessage, statusBadge } from './shared.js';

const PDF = 'application/pdf';

/** Everything the actions need: the quote as it is now and a way to replace it. */
function actionsFor(context, quote) {
  const today = localIso();
  const { business, receipts } = context.store.get();
  const { received } = quoteBalance(quote, receipts);
  const change = (next, message) => {
    const saved = save(
      context,
      state => (state.quotes[state.quotes.findIndex(q => q.id === quote.id)] = next),
      message
    );
    if (saved) context.render();
  };
  /** A draft is dated on the day it leaves, so the document is made from the quote already marked as sent. */
  const outgoing = quote.status === 'draft' ? withStatus(quote, 'sent', today) : quote;
  const charge = pixCharge({ quote: outgoing, business, received });
  const document = () => [quoteFileName(outgoing), quotePdf(outgoing, business, charge), PDF];
  return {
    charge,
    change,
    message: quoteMessage(outgoing, business, charge),
    markSent: () => quote.status === 'draft' && change(outgoing),
    share: async () => {
      const result = await shareFile(...document(), `Orçamento nº ${quoteLabel(quote.number)}`);
      if (sharedMessage(result)) toast(sharedMessage(result));
      if (result === 'shared' && quote.status === 'draft') change(outgoing);
    },
    download: async () => {
      await saveFile(...document());
      toast('PDF baixado.');
    },
    setStatus: status => change(withStatus(quote, status, today), `Situação: ${STATUS[status]}.`),
    renew: () => change(renewed(quote, today), 'Validade renovada a partir de hoje. Mande de novo ao cliente.'),
    duplicate: () => {
      const id = newId();
      const copied = save(
        context,
        state => state.quotes.push(duplicateQuote(quote, { id, number: state.lastQuote + 1, today })),
        'Cópia criada como rascunho.'
      );
      if (copied) context.go(`editar/${id}`);
    },
    remove: async () => {
      const agreed = await confirmDialog({
        title: `Apagar o orçamento nº ${quoteLabel(quote.number)}?`,
        text: 'Não dá para desfazer. Os recibos feitos a partir dele continuam guardados.',
        confirmLabel: 'Apagar',
        danger: true,
      });
      if (!agreed) return;
      const removed = save(
        context,
        state => {
          state.quotes = state.quotes.filter(q => q.id !== quote.id);
          if (state.draft?.id === quote.id) state.draft = null;
        },
        'Orçamento apagado.'
      );
      if (removed) context.go('');
    },
  };
}

const sendSection = (quote, actions) =>
  h(
    'section',
    { class: 'card' },
    h('h2', null, 'Mandar para o cliente'),
    h(
      'div',
      { class: 'actions' },
      button('Enviar PDF', actions.share, { kind: 'primary' }),
      linkButton('Enviar texto no WhatsApp', whatsappLink(actions.message, quote.client.phone), {
        target: '_blank',
        rel: 'noopener noreferrer',
        // After the click ends: redrawing now would remove the link before the browser follows it.
        onclick: () => setTimeout(actions.markSent),
      }),
      button('Baixar PDF', actions.download)
    ),
    quote.status === 'draft' &&
      h('p', { class: 'hint' }, 'Ao enviar, ele passa para "Enviado" e a validade começa a contar de hoje.')
  );

function validitySection(quote, actions) {
  const state = validityState(quote, localIso());
  if (state !== 'expiring' && state !== 'expired') return null;
  return h(
    'div',
    { class: 'notice', role: 'note' },
    h('p', null, `${state === 'expired' ? 'Venceu' : 'Vence'} em ${brDate(validUntil(quote))} e está sem resposta.`),
    button(`Renovar por ${quote.validityDays} dias`, actions.renew)
  );
}

const statusSection = (quote, actions) =>
  h(
    'section',
    { class: 'card' },
    h('h2', { id: 'status-title' }, 'Situação'),
    h(
      'div',
      { class: 'chips', role: 'group', 'aria-labelledby': 'status-title' },
      Object.entries(STATUS).map(([status, label]) =>
        h(
          'button',
          {
            type: 'button',
            class: 'chip',
            'aria-pressed': String(status === quote.status),
            onclick: () => actions.setStatus(status),
          },
          label
        )
      )
    )
  );

const itemRow = item =>
  h(
    'li',
    null,
    h(
      'span',
      { class: 'row-main' },
      h('span', null, item.description),
      h('span', { class: 'hint' }, `${quantityText(item)} x ${brl(item.price)}`)
    ),
    h('span', { class: 'number' }, brl(lineTotal(item)))
  );

const totalRow = ([label, value, strong]) =>
  h('div', { class: strong ? 'strong' : null }, h('dt', null, label), h('dd', null, brl(value)));

/** The document on the screen, with the same content as the PDF. */
function paper(quote) {
  const totals = quoteTotals(quote);
  const groups = Object.keys(KINDS).map(kind => [kind, quote.items.filter(item => item.kind === kind)]);
  const rows = [
    totals.services > 0 && totals.materials > 0 && ['Serviços', totals.services],
    totals.services > 0 && totals.materials > 0 && ['Materiais', totals.materials],
    totals.discount > 0 && ['Desconto', -totals.discount],
    ['Total', totals.total, true],
    totals.deposit > 0 && ['Sinal', totals.deposit],
    totals.deposit > 0 && ['Restante', totals.rest],
  ].filter(Boolean);
  const details = [
    ['Prazo', schedule(quote)],
    ['Pagamento', quote.payment],
    ['Validade', `até ${brDate(validUntil(quote))}`],
    ['Observações', quote.notes],
  ].filter(([, text]) => text);
  return h(
    'section',
    { class: 'card paper', 'aria-label': 'Conteúdo do orçamento' },
    h('p', { class: 'paper-client' }, h('strong', null, quote.client.name), h('span', null, quote.client.address)),
    groups.map(
      ([kind, items]) =>
        items.length > 0 && [
          h('h2', null, kind === 'service' ? 'Serviços' : 'Materiais'),
          h('ul', { class: 'list items' }, items.map(itemRow)),
        ]
    ),
    h('dl', { class: 'totals' }, rows.map(totalRow)),
    details.map(([label, text]) => h('p', { class: 'detail' }, h('strong', null, `${label}: `), text))
  );
}

const amountText = value => h('strong', { class: 'number' }, brl(value));

function paymentsSection(context, quote, charge) {
  const receipts = context.store.get().receipts.filter(receipt => receipt.quoteId === quote.id);
  const { received, balance } = quoteBalance(quote, receipts);
  const { deposit } = quoteTotals(quote);
  const wantsDeposit = deposit > 0 && received === 0;
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Pagamentos'),
    h('p', null, 'Recebido: ', amountText(received), ' · Falta receber: ', amountText(balance)),
    receipts.length > 0 &&
      h(
        'ul',
        { class: 'list' },
        receipts.map(receipt =>
          h(
            'li',
            null,
            h(
              'a',
              { href: `#/recibo/${receipt.id}` },
              `Recibo nº ${quoteLabel(receipt.number)} (${RECEIPT_KINDS[receipt.kind].toLowerCase()})`
            ),
            h('span', { class: 'number' }, brl(receipt.amount))
          )
        )
      ),
    balance > 0 &&
      h(
        'div',
        { class: 'actions' },
        wantsDeposit && linkButton('Recibo do sinal', `#/novo-recibo/${quote.id}.deposit`),
        linkButton(received > 0 ? 'Recibo do restante' : 'Recibo do total', `#/novo-recibo/${quote.id}`)
      ),
    charge && [
      h('h3', null, `Pix do ${charge.label}: ${brl(charge.amount)}`),
      qrImage(charge.code, `QR Code Pix de ${brl(charge.amount)}`),
      h('p', { class: 'hint' }, 'O mesmo código vai no PDF e no texto.'),
    ]
  );
}

export function quoteScreen(context) {
  const quote = context.store.get().quotes.find(({ id }) => id === context.param);
  if (!quote) return notFound('Orçamento', '#/');
  const actions = actionsFor(context, quote);
  const missing = missingInfo(quote);
  return h(
    'div',
    { class: 'screen' },
    backLink('#/', 'Orçamentos'),
    h(
      'div',
      { class: 'title-row' },
      h('h1', null, `Orçamento nº ${quoteLabel(quote.number)}`),
      statusBadge(quote.status)
    ),
    quote.title && h('p', { class: 'subtitle' }, quote.title),
    validitySection(quote, actions),
    paper(quote),
    missing.length > 0 &&
      h(
        'p',
        { class: 'hint tip' },
        `O art. 40 do Código de Defesa do Consumidor também pede no orçamento: ${missing.join(', ')}.`
      ),
    sendSection(quote, actions),
    h(
      'div',
      { class: 'actions block' },
      linkButton('Editar', `#/editar/${quote.id}`),
      context.plan.canAdd('quotes', context.store.get().quotes.length) && button('Duplicar', actions.duplicate),
      button('Apagar', actions.remove, { kind: 'danger' })
    ),
    statusSection(quote, actions),
    paymentsSection(context, quote, actions.charge),
    h('p', { class: 'hint' }, 'Orçamento e recibo não são nota fiscal.')
  );
}

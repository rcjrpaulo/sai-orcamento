// Receipts: list, new one (from a quote or on its own) and the document.
import { h } from '../kit/dom.js';
import { saveFile, shareFile, whatsappLink } from '../kit/files.js';
import { button, confirmDialog, emptyState, field, form, linkButton, showErrors, toast } from '../kit/widgets.js';
import { brDate, localIso } from '../../core/dates.js';
import { brl, round } from '../../core/money.js';
import { newId } from '../../core/text.js';
import { receiptFileName, receiptPdf } from '../../domain/documents.js';
import { receiptBalance, receiptMessage, receiptStatement } from '../../domain/messages.js';
import { quoteLabel } from '../../domain/quotes.js';
import {
  METHODS,
  RECEIPT_KINDS,
  createReceipt,
  quoteBalance,
  receiptErrors,
  settleReceipt,
} from '../../domain/receipts.js';
import { MAX_PRICE, MAX_QUANTITY } from '../../domain/state.js';
import { backLink, notFound, save, sharedMessage } from './shared.js';

const receiptRow = receipt =>
  h(
    'li',
    null,
    h(
      'a',
      { class: 'row', href: `#/recibo/${receipt.id}` },
      h('span', { class: 'row-main' }, h('strong', null, receipt.payer), h('span', null, receipt.reference)),
      h('strong', { class: 'number' }, brl(receipt.amount)),
      h('span', { class: 'row-note' }, `Nº ${quoteLabel(receipt.number)} · ${brDate(receipt.date)}`),
      h('span', { class: 'row-end' }, h('span', { class: 'badge' }, RECEIPT_KINDS[receipt.kind]))
    )
  );

export function receiptsScreen(context) {
  const receipts = [...context.store.get().receipts].sort(
    (a, b) => b.date.localeCompare(a.date) || b.number - a.number
  );
  return h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'title-row' },
      h('h1', null, 'Recibos'),
      receipts.length > 0 && linkButton('Recibo avulso', '#/novo-recibo', { kind: 'primary' })
    ),
    receipts.length
      ? h('ul', { class: 'list rows' }, receipts.map(receiptRow))
      : emptyState(
          'Recibo com o valor por extenso',
          'Recebeu o sinal ou o total de um orçamento? Abra o orçamento e toque em "Recibo". Para um serviço sem orçamento, faça um recibo avulso.',
          linkButton('Fazer recibo avulso', '#/novo-recibo', { kind: 'primary' })
        )
  );
}

export function receiptFormScreen(context) {
  const [quoteId, wanted] = context.param.split('.');
  const { quotes, receipts } = context.store.get();
  const quote = quotes.find(({ id }) => id === quoteId);
  if (quoteId && !quote) return notFound('Orçamento', '#/');
  const draft = createReceipt({ quote, receipts, wanted, today: localIso() });
  const balance = quote ? quoteBalance(quote, receipts).balance : MAX_PRICE * MAX_QUANTITY;
  const submit = (values, element) => {
    if (!showErrors(element, receiptErrors(values, balance))) return;
    const id = newId();
    const receipt = settleReceipt({ ...draft, ...values, amount: round(values.amount), id }, { quote, receipts });
    const saved = save(
      context,
      state => state.receipts.push({ ...receipt, number: state.lastReceipt + 1 }),
      'Recibo guardado.'
    );
    if (saved) context.go(`recibo/${id}`);
  };
  return h(
    'div',
    { class: 'screen' },
    backLink(quote ? `#/orcamento/${quote.id}` : '#/recibos', 'Voltar'),
    h('h1', null, 'Novo recibo'),
    quote && h('p', { class: 'subtitle' }, `Orçamento nº ${quoteLabel(quote.number)}. Falta receber ${brl(balance)}.`),
    form(
      { class: 'card', onsubmit: submit },
      field({ label: 'Quem pagou', name: 'payer', value: draft.payer, maxlength: 100 }),
      field({ label: 'CPF ou CNPJ de quem pagou (opcional)', name: 'document', value: draft.document, maxlength: 20 }),
      h(
        'div',
        { class: 'grid' },
        field({
          label: 'Valor recebido',
          name: 'amount',
          kind: 'money',
          value: draft.amount || '',
          placeholder: '24,90',
        }),
        field({ label: 'Data do pagamento', name: 'date', kind: 'date', value: draft.date })
      ),
      field({
        label: 'Referente a',
        name: 'reference',
        value: draft.reference,
        placeholder: 'instalação de duas tomadas',
        maxlength: 400,
      }),
      field({
        label: 'Forma de pagamento',
        name: 'method',
        kind: 'select',
        value: draft.method,
        options: METHODS.map(method => [method, method]),
      }),
      button('Guardar recibo', null, { kind: 'primary', type: 'submit' })
    )
  );
}

function receiptActions(context, receipt) {
  const { business, quotes } = context.store.get();
  const phone = quotes.find(({ id }) => id === receipt.quoteId)?.client.phone;
  const document = () => [receiptFileName(receipt), receiptPdf(receipt, business), 'application/pdf'];
  const share = async () => {
    const message = sharedMessage(await shareFile(...document(), `Recibo nº ${quoteLabel(receipt.number)}`));
    if (message) toast(message);
  };
  const download = async () => {
    await saveFile(...document());
    toast('PDF baixado.');
  };
  const remove = async () => {
    const agreed = await confirmDialog({
      title: `Apagar o recibo nº ${quoteLabel(receipt.number)}?`,
      text: 'Não dá para desfazer, e o valor deixa de contar como recebido. O PDF que o cliente já tem continua com ele.',
      confirmLabel: 'Apagar',
      danger: true,
    });
    if (!agreed) return;
    const change = state => (state.receipts = state.receipts.filter(({ id }) => id !== receipt.id));
    if (save(context, change, 'Recibo apagado.')) context.go('recibos');
  };
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Mandar para o cliente'),
    h(
      'div',
      { class: 'actions' },
      button('Enviar PDF', share, { kind: 'primary' }),
      linkButton('Enviar texto no WhatsApp', whatsappLink(receiptMessage(receipt, business), phone), {
        target: '_blank',
        rel: 'noopener noreferrer',
      }),
      button('Baixar PDF', download),
      button('Apagar', remove, { kind: 'danger' })
    ),
    h('p', { class: 'hint' }, 'Errou alguma coisa? Apague e faça outro: um recibo entregue não deve mudar.')
  );
}

export function receiptScreen(context) {
  const { receipts, business } = context.store.get();
  const receipt = receipts.find(({ id }) => id === context.param);
  if (!receipt) return notFound('Recibo', '#/recibos');
  const missing = [!business.name && 'seu nome', !business.city && 'sua cidade'].filter(Boolean);
  return h(
    'div',
    { class: 'screen' },
    backLink('#/recibos', 'Recibos'),
    h('h1', null, `Recibo nº ${quoteLabel(receipt.number)}`),
    h(
      'section',
      { class: 'card paper', 'aria-label': 'Conteúdo do recibo' },
      h('p', { class: 'total' }, brl(receipt.amount)),
      h('p', null, receiptStatement(receipt)),
      h('p', { class: 'hint' }, `${receipt.method}, ${brDate(receipt.date)}. ${receiptBalance(receipt)}`)
    ),
    missing.length > 0 &&
      h(
        'p',
        { class: 'notice', role: 'note' },
        `O recibo precisa dizer quem recebeu e onde. Falta ${missing.join(' e ')}: `,
        h('a', { href: '#/negocio' }, 'preencha em Meu negócio'),
        '.'
      ),
    receiptActions(context, receipt),
    receipt.quoteId && linkButton('Abrir o orçamento', `#/orcamento/${receipt.quoteId}`),
    h('p', { class: 'hint' }, 'O PDF tem espaço para sua assinatura. Recibo não é nota fiscal.')
  );
}

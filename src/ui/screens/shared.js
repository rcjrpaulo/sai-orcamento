// Small pieces used by more than one screen of this product.
import { h } from '../kit/dom.js';
import { linkButton, toast } from '../kit/widgets.js';
import { STATUS } from '../../domain/quotes.js';

const NOT_SAVED = 'O aparelho não deixou salvar. Libere espaço ou baixe um backup em Ajustes e tente de novo.';

/** Changes the state and tells the person how it went. Returns whether it was saved. */
export function save(context, change, message = '') {
  const saved = context.store.update(change);
  if (!saved || message) toast(saved ? message : NOT_SAVED);
  return saved;
}

/** Message for the result of shareFile(). */
export const sharedMessage = result =>
  ({ shared: '', cancelled: '', saved: 'PDF baixado. Anexe na conversa com o cliente.' })[result];

export const statusBadge = status => h('span', { class: `badge ${status}` }, STATUS[status]);

/** Row of suggestions that fill the form with one tap. */
export const suggestions = (title, options, onpick) =>
  options.length > 0 &&
  h(
    'div',
    { class: 'suggestions', role: 'group', 'aria-label': title },
    h('p', { class: 'hint' }, title),
    h(
      'div',
      { class: 'chips scroll' },
      options.map(([label, value]) =>
        h('button', { type: 'button', class: 'chip', onclick: () => onpick(value) }, label)
      )
    )
  );

export const backLink = (href, label) => h('a', { class: 'back', href }, `‹ ${label}`);

export const notFound = (what, href) =>
  h(
    'div',
    { class: 'screen' },
    h('h1', null, `${what} não encontrado`),
    h('p', null, 'Ele pode ter sido apagado deste aparelho.'),
    linkButton('Voltar', href)
  );

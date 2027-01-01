// SAMPLE SCREEN: replace this file.
import { h } from '../kit/dom.js';
import { button, field, form, showErrors } from '../kit/widgets.js';
import { limitNotice } from '../kit/app.js';
import { LIMITS_TEXT } from '../../domain/product.js';

export function homeScreen(context) {
  const { store, plan } = context;
  const { notes } = store.get();
  const add = ({ note }, element) => {
    if (!showErrors(element, note ? {} : { note: 'Escreva alguma coisa.' })) return;
    store.update(state => state.notes.push(note));
    context.render();
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Anotações'),
    plan.canAdd('notes', notes.length)
      ? form(
          { class: 'card', onsubmit: add },
          field({ label: 'Anotação', name: 'note' }),
          button('Guardar', null, { kind: 'primary', type: 'submit' })
        )
      : limitNotice(context, LIMITS_TEXT),
    h(
      'ul',
      { class: 'list' },
      notes.map(note => h('li', null, note))
    )
  );
}

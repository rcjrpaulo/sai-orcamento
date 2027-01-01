// Interface pieces shared by every screen.
import { h } from './dom.js';
import { parseNumber, plain, decimal } from '../../core/money.js';
import { qrModules } from '../../core/qr.js';

export const button = (label, onclick, { kind = 'secondary', type = 'button', ...props } = {}) =>
  h('button', { type, class: `button ${kind}`, onclick, ...props }, label);

export const linkButton = (label, href, { kind = 'secondary', ...props } = {}) =>
  h('a', { class: `button ${kind}`, href, ...props }, label);

/** What changes from one kind of control to another. Kinds that are not here are numbers. */
const CONTROLS = {
  select: (props, value, options) =>
    h(
      'select',
      { ...props, value: String(value) },
      options.map(([v, text]) => h('option', { value: v }, text))
    ),
  multiline: (props, value) => h('textarea', { rows: 3, maxlength: 1000, ...props, value }),
  checkbox: (props, value) => h('input', { type: 'checkbox', ...props, checked: Boolean(value) }),
  date: (props, value) => h('input', { type: 'date', ...props, value }),
  tel: (props, value) => h('input', { type: 'tel', maxlength: 20, ...props, value }),
  text: (props, value) => h('input', { type: 'text', maxlength: 200, autocomplete: 'off', ...props, value }),
};
const SHOW_NUMBER = {
  money: value => decimal(value),
  number: value => plain(value),
  integer: value => plain(value, 0),
};

function numberControl(props, kind, value) {
  const shown = typeof value === 'number' ? SHOW_NUMBER[kind](value) : value;
  const inputmode = kind === 'integer' ? 'numeric' : 'decimal';
  return h('input', { type: 'text', inputmode, maxlength: 15, autocomplete: 'off', ...props, value: shown });
}

let counter = 0;
/**
 * Labelled field. kind: text, multiline, money, number, integer, date, select, checkbox, tel.
 * `options` of a select: [[value, label]]. Extra props go to the control.
 */
export function field({ label, name, kind = 'text', value = '', hint = '', options = [], ...rest }) {
  const id = `field-${name}-${++counter}`;
  const hintId = hint ? `${id}-hint` : null;
  const props = { id, name, 'data-kind': kind, 'aria-describedby': hintId, ...rest };
  return h(
    'div',
    { class: `field field-${kind}` },
    h('label', { for: id }, label),
    CONTROLS[kind] ? CONTROLS[kind](props, value, options) : numberControl(props, kind, value),
    hint && h('p', { class: 'hint', id: hintId }, hint),
    h('p', { class: 'field-error', id: `${id}-error`, role: 'alert' })
  );
}

/** Values of the named controls: numbers for money/number/integer (null when it is not a number), booleans for checkboxes. */
export function readForm(form) {
  const values = {};
  for (const control of form.querySelectorAll('[name]')) {
    const { kind } = control.dataset;
    if (kind === 'checkbox') values[control.name] = control.checked;
    else if (kind === 'integer') {
      const number = parseNumber(control.value);
      values[control.name] = Number.isInteger(number) ? number : null;
    } else if (kind === 'money' || kind === 'number') values[control.name] = parseNumber(control.value);
    else values[control.name] = control.value.trim();
  }
  return values;
}

/** Shows the messages next to the fields ({ name: 'Informe o nome' }) and focuses the first. Returns true if there is none. */
export function showErrors(form, errors) {
  let first = null;
  for (const control of form.querySelectorAll('[name]')) {
    const message = errors[control.name] ?? '';
    const error = form.querySelector(`#${control.id}-error`);
    error.textContent = message;
    if (message) {
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-errormessage', error.id);
      first ??= control;
    } else {
      control.removeAttribute('aria-invalid');
      control.removeAttribute('aria-errormessage');
    }
  }
  first?.focus();
  return !first;
}

/** A message about a field disappears when the person starts to fix it. */
function clearError({ target }) {
  if (!target.hasAttribute?.('aria-invalid')) return;
  document.getElementById(target.getAttribute('aria-errormessage')).textContent = '';
  target.removeAttribute('aria-invalid');
  target.removeAttribute('aria-errormessage');
}

/** Form that calls `onsubmit(values, form)`. */
export const form = (props, ...children) => {
  const { onsubmit, ...rest } = props;
  const element = h('form', { novalidate: true, ...rest }, ...children);
  element.addEventListener('input', clearError);
  element.addEventListener('submit', event => {
    event.preventDefault();
    onsubmit(readForm(element), element);
  });
  return element;
};

export const emptyState = (title, text, action) =>
  h('div', { class: 'empty' }, h('h2', null, title), h('p', null, text), action);

/** Short message that disappears by itself. Screen readers announce it. */
export function toast(message) {
  let area = document.querySelector('.toast-area');
  if (!area) {
    area = h('div', { class: 'toast-area', role: 'status', 'aria-live': 'polite' });
    document.body.append(area);
  }
  const item = h('p', { class: 'toast' }, message);
  area.append(item);
  setTimeout(() => item.remove(), 5000);
}

/** Asks before something that cannot be undone. Resolves to true or false. */
export function confirmDialog({ title, text, confirmLabel, danger = false }) {
  return new Promise(resolve => {
    const finish = answer => {
      dialog.close();
      dialog.remove();
      resolve(answer);
    };
    const dialog = h(
      'dialog',
      { class: 'dialog', 'aria-labelledby': 'dialog-title' },
      h('h2', { id: 'dialog-title' }, title),
      h('p', null, text),
      h(
        'div',
        { class: 'actions' },
        button('Cancelar', () => finish(false)),
        button(confirmLabel, () => finish(true), { kind: danger ? 'danger' : 'primary' })
      )
    );
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      finish(false);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** QR Code as SVG, with the quiet zone. */
export function qrImage(text, label) {
  const modules = qrModules(text);
  const size = modules.length + 8;
  const path = modules.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return h(
    'svg',
    { class: 'qr', viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': label, 'shape-rendering': 'crispEdges' },
    h('rect', { width: size, height: size, fill: '#fff' }),
    h('path', { d: path, fill: '#000' })
  );
}

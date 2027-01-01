// The only way the app creates elements. Texts always become text nodes, so nothing a person types turns into HTML.

const SVG = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'line', 'polyline', 'polygon', 'text', 'title', 'use']);

function setProp(element, name, value) {
  if (value == null || value === false) return;
  if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
  else if (name === 'style') Object.entries(value).forEach(([key, v]) => element.style.setProperty(key, v));
  else if (name === 'value') element.value = value;
  else element.setAttribute(name, value === true ? '' : value);
}

/** h('button', { class: 'x', onclick: fn }, 'Salvar', otherElement) */
export function h(tag, props, ...children) {
  const element = SVG_TAGS.has(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  append(element, children);
  // After the children: a <select> only accepts its value once the options exist.
  Object.entries(props ?? {}).forEach(([name, value]) => setProp(element, name, value));
  return element;
}

export function append(element, children) {
  children.flat(Infinity).forEach(child => {
    if (child == null || child === false) return;
    element.append(child instanceof Node ? child : String(child));
  });
  return element;
}

/** Swaps everything inside the element. */
export function replace(element, ...children) {
  element.replaceChildren();
  return append(element, children);
}

// Page of the app in jsdom, with what jsdom does not have (dialogs, scrolling, file addresses).
import { webcrypto } from 'node:crypto';
import { JSDOM } from 'jsdom';

// The one-minute timer that releases a download must not keep the test process alive.
const originalSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (callback, ms, ...args) => {
  const timer = originalSetTimeout(callback, ms, ...args);
  if (ms >= 5000) timer.unref?.();
  return timer;
};

const GLOBALS = ['window', 'document', 'location', 'navigator', 'Node', 'FileReader', 'File', 'Blob', 'Event'];

/** Opens an empty app page and installs the browser globals. Returns { window, close }. */
export function openDom(html = '<div id="app"></div>', { config, url = 'https://example.test/modelo/app/' } = {}) {
  const settings = config ? `<script type="application/json" id="app-config">${JSON.stringify(config)}</script>` : '';
  const dom = new JSDOM(`<!DOCTYPE html><html data-base="/modelo"><body>${html}${settings}</body></html>`, { url });
  const { window } = dom;
  window.scrollTo = () => {};
  window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
  const previous = GLOBALS.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  GLOBALS.forEach(name =>
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true })
  );
  return {
    window,
    document: window.document,
    close() {
      previous.forEach(([name, descriptor]) =>
        descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]
      );
      window.close();
    },
  };
}

export const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

/** Waits until `condition` is true. Fails after two seconds. */
export async function until(condition) {
  for (let i = 0; i < 200; i++) {
    if (condition()) return;
    await wait(10);
  }
  throw new Error('The condition was never met');
}

/** Types in a field found by its label. */
export function fill(label, value) {
  const element = [...document.querySelectorAll('label')].find(l => l.textContent === label);
  if (!element) throw new Error(`No field "${label}"`);
  const control = document.getElementById(element.getAttribute('for'));
  if (control.type === 'checkbox') control.checked = value;
  else control.value = value;
  control.dispatchEvent(new window.Event('input', { bubbles: true }));
  control.dispatchEvent(new window.Event('change', { bubbles: true }));
  return control;
}

/** Clicks the button or link with this exact text. */
export function click(text, root = document) {
  const element = [...root.querySelectorAll('button, a')].find(e => e.textContent === text);
  if (!element) throw new Error(`No button "${text}"`);
  element.click();
  return element;
}

// Kit of the interface, in jsdom: elements, storage, files, fields, routes, settings and the paid version.
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { click, fill, openDom, until, wait } from '../_dom.js';
import { h, replace } from '../../src/ui/kit/dom.js';
import { createStore, safeStorage } from '../../src/ui/kit/store.js';
import * as files from '../../src/ui/kit/files.js';
import * as widgets from '../../src/ui/kit/widgets.js';
import { limitNotice, parseRoute, readConfig, startApp } from '../../src/ui/kit/app.js';
import { restore } from '../../src/ui/kit/settings.js';
import { signLicense } from '../../src/core/license.js';

const CONFIG = { name: 'Modelo', slug: 'modelo', siteUrl: '/modelo', platform: 'web', salesOn: false };
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const SALES = {
  ...CONFIG,
  salesOn: true,
  price: '19,90',
  contactEmail: 'a@b.com',
  checkoutUrl: '',
  pix: { key: 'a@b.com', name: 'Ana', city: 'Recife' },
  licensePublicKey: publicJwk,
};
let page;
let saved;
beforeEach(() => {
  page = openDom();
  saved = [];
  URL.createObjectURL = blob => (saved.push(blob), 'blob:test');
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () {
    if (this.download) saved.at(-1).name = this.download;
    else if (this.getAttribute('href')?.startsWith('#')) location.hash = this.getAttribute('href');
  };
});
afterEach(() => page.close());

const product = {
  parse: raw => ({ items: Array.isArray(raw?.items) ? raw.items.filter(i => typeof i === 'string') : [] }),
  limits: { items: 1 },
  limitsText: 'Grátis: 1 item.',
  nav: [['', 'Itens']],
  sections: { ver: '' },
  screens: {
    '': context =>
      h(
        'div',
        null,
        h('h1', null, 'Itens'),
        h(
          'ul',
          null,
          context.store.get().items.map(i => h('li', null, i))
        ),
        !context.plan.canAdd('items', 1) && limitNotice(context, 'Acabou')
      ),
    ver: ({ param }) => h('p', null, `param=${param}`),
  },
};
const start = (config = CONFIG, extra = {}) =>
  startApp({ ...product, ...extra }, { root: document.getElementById('app'), config });
const main = () => document.querySelector('main').textContent;
const toasts = () => document.querySelector('.toast-area')?.textContent ?? '';

test('what a person types never becomes HTML', () => {
  const attack = '<img src=x onerror=alert(1)>';
  const element = h(
    'p',
    { title: attack, class: null, hidden: false, style: { color: 'red' } },
    attack,
    null,
    false,
    0,
    [h('b', null, 'x')]
  );
  assert.equal(element.querySelector('img'), null);
  assert.equal(element.textContent, `${attack}0x`);
  assert.equal(element.style.color, 'red');
  assert.equal(element.hasAttribute('hidden'), false);
  assert.equal(h('svg', null, h('path')).firstChild.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(replace(element, 'y').textContent, 'y');
});

test('the state survives damaged data and a full device', () => {
  const memory = new Map([['k', '{damaged']]);
  const storage = {
    getItem: k => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, v),
    removeItem: k => memory.delete(k),
  };
  const store = createStore({ key: 'k', parse: product.parse, storage });
  assert.deepEqual(store.get(), { items: [] });
  assert.equal(
    store.update(s => s.items.push('a', 5)),
    true
  );
  assert.deepEqual(store.get(), { items: ['a'] });
  storage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  assert.equal(
    store.update(s => s.items.push('b')),
    false
  );
  assert.deepEqual(store.get(), { items: ['a'] });
  memory.set('k', '{"items":["z"]}');
  store.reload();
  assert.deepEqual(store.get(), { items: ['z'] });
  store.clear();
  assert.equal(memory.size, 0);
  storage.removeItem = () => {
    throw new Error('blocked');
  };
  store.clear();
  assert.deepEqual(store.get(), { items: [] });
});

test('blocked storage becomes memory', () => {
  assert.equal(safeStorage(), window.localStorage);
  const storage = safeStorage(() => {
    throw new Error('blocked');
  });
  storage.setItem('a', '1');
  assert.equal(storage.getItem('a'), '1');
  storage.removeItem('a');
  assert.equal(storage.getItem('a'), null);
});

test('files are downloaded, shared or given to the Android app', async () => {
  await files.saveFile('a.txt', 'oi', 'text/plain');
  assert.equal(saved[0].name, 'a.txt');
  assert.equal(await files.shareFile('b.txt', 'oi', 'text/plain'), 'saved');
  let outcome = () => Promise.resolve();
  navigator.canShare = () => true;
  navigator.share = () => outcome();
  assert.equal(await files.shareFile('b.txt', 'oi', 'text/plain'), 'shared');
  outcome = () => Promise.reject(Object.assign(new Error(), { name: 'AbortError' }));
  assert.equal(await files.shareFile('b.txt', 'oi', 'text/plain'), 'cancelled');
  outcome = () => Promise.reject(new Error('NotAllowed'));
  assert.equal(await files.shareFile('b.txt', 'oi', 'text/plain'), 'saved');
  const calls = [];
  window.AndroidShell = { saveFile: (...a) => calls.push(a), shareFile: (...a) => calls.push(a) };
  await files.saveFile('a.txt', 'oi', 'text/plain');
  await files.shareFile('a.txt', 'oi', 'text/plain', 'veja');
  assert.deepEqual(calls, [
    ['a.txt', 'text/plain', 'b2k='],
    ['a.txt', 'text/plain', 'b2k=', 'veja'],
  ]);
});

test('a file that cannot be read is an error, not silence', async () => {
  window.AndroidShell = { saveFile: () => {} };
  const Original = globalThis.FileReader;
  globalThis.FileReader = class {
    error = new Error('unreadable');
    readAsDataURL() {
      this.onerror();
    }
  };
  await assert.rejects(files.saveFile('a', 'b', 'text/plain'), /unreadable/);
  globalThis.FileReader = Original;
});

test('WhatsApp links and copying', async () => {
  assert.equal(
    files.whatsappLink('Olá & tchau', '(11) 98765-4321'),
    'https://wa.me/5511987654321?text=Ol%C3%A1%20%26%20tchau'
  );
  assert.equal(files.whatsappLink('x'), 'https://wa.me/?text=x');
  assert.equal(files.whatsappLink('x', '+5511987654321'), 'https://wa.me/5511987654321?text=x');
  assert.equal(await files.copyText('x'), false);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
  assert.equal(await files.copyText('x'), true);
});

test('photos are reduced and redrawn', async () => {
  const drawn = [];
  globalThis.createImageBitmap = async () => ({ width: 4000, height: 2000, close: () => {} });
  let result = new Blob(['jpeg']);
  window.HTMLCanvasElement.prototype.getContext = () => ({
    fillRect: () => {},
    drawImage: (...a) => drawn.push(a.slice(3)),
  });
  window.HTMLCanvasElement.prototype.toBlob = done => done(result);
  assert.equal(await files.photoToJpeg({}, 1000), result);
  assert.deepEqual(drawn, [[1000, 500]]);
  result = null;
  await assert.rejects(files.photoToJpeg({}), /could not be converted/);
  delete globalThis.createImageBitmap;
});

test('fields read numbers, show errors and focus the first one', () => {
  const values = [];
  const element = widgets.form(
    { onsubmit: v => values.push(v) },
    widgets.field({ label: 'Nome', name: 'name', value: 'Ana', hint: 'Dica' }),
    widgets.field({ label: 'Preço', name: 'price', kind: 'money', value: 1234.5 }),
    widgets.field({ label: 'Medida', name: 'size', kind: 'number', value: 1.25 }),
    widgets.field({ label: 'Quantidade', name: 'count', kind: 'integer', value: 2 }),
    widgets.field({ label: 'Outra', name: 'other', kind: 'integer', value: '1,5' }),
    widgets.field({ label: 'Dia', name: 'day', kind: 'date', value: '2027-01-02' }),
    widgets.field({ label: 'Telefone', name: 'phone', kind: 'tel' }),
    widgets.field({ label: 'Texto', name: 'text', kind: 'multiline', value: 'a\nb' }),
    widgets.field({
      label: 'Tipo',
      name: 'type',
      kind: 'select',
      value: 2,
      options: [
        [1, 'Um'],
        [2, 'Dois'],
      ],
    }),
    widgets.field({ label: 'Aceita', name: 'ok', kind: 'checkbox', value: true }),
    widgets.button('Salvar', null, { type: 'submit' })
  );
  document.body.append(element);
  click('Salvar');
  assert.deepEqual(values[0], {
    name: 'Ana',
    price: 1234.5,
    size: 1.25,
    count: 2,
    other: null,
    day: '2027-01-02',
    phone: '',
    text: 'a\nb',
    type: '2',
    ok: true,
  });
  assert.equal(widgets.showErrors(element, { price: 'Preço errado', size: 'Medida errada' }), false);
  assert.equal(document.activeElement.name, 'price');
  assert.match(element.textContent, /Preço errado.*Medida errada/);
  assert.equal(element.querySelector('[name=price]').getAttribute('aria-invalid'), 'true');
  for (const name of ['price', 'text'])
    element.querySelector(`[name=${name}]`).dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(element.querySelector('[name=price]').hasAttribute('aria-invalid'), false);
  assert.doesNotMatch(element.textContent, /Preço errado/);
  assert.match(element.textContent, /Medida errada/);
  assert.equal(widgets.showErrors(element, {}), true);
  assert.equal(element.querySelector('[name=price]').hasAttribute('aria-invalid'), false);
  assert.match(widgets.emptyState('Nada', 'Comece', widgets.linkButton('Ir', '#/')).textContent, /NadaComeceIr/);
  assert.match(widgets.qrImage('oi', 'QR').querySelector('path').getAttribute('d'), /^M4 4h1v1h-1z/);
});

test('the confirmation answers yes, no and Esc; the toast goes away', async t => {
  const ask = () => widgets.confirmDialog({ title: 'Apagar?', text: 'Some', confirmLabel: 'Apagar', danger: true });
  let answer = ask();
  click('Apagar');
  assert.equal(await answer, true);
  answer = widgets.confirmDialog({ title: 'Ok?', text: '', confirmLabel: 'Sim' });
  click('Cancelar');
  assert.equal(await answer, false);
  answer = ask();
  document.querySelector('dialog').dispatchEvent(new window.Event('cancel', { cancelable: true }));
  assert.equal(await answer, false);
  assert.equal(document.querySelector('dialog'), null);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  widgets.toast('Salvo');
  widgets.toast('De novo');
  assert.equal(toasts(), 'SalvoDe novo');
  t.mock.timers.tick(5001);
  assert.equal(toasts(), '');
});

test('routes, titles and navigation', async () => {
  assert.deepEqual(parseRoute('#/ver/a%20b'), { path: 'ver', param: 'a b' });
  assert.deepEqual(parseRoute('#/ver/%E0%A4%A'), { path: 'ver', param: '' });
  const app = await start();
  assert.equal(document.title, 'Itens | Modelo');
  assert.equal(document.querySelector('[aria-current=page]').textContent, 'Itens');
  app.go('ver/7');
  await until(() => main() === 'param=7');
  assert.equal(document.querySelector('[aria-current=true]').textContent, 'Itens');
  assert.equal(document.title, 'Modelo');
  assert.equal(document.activeElement.id, 'conteudo');
  app.go('constructor');
  await until(() => main() === 'Itens');
  app.go('completa');
  await wait(20);
  assert.equal(main(), 'Itens', 'there is no purchase screen while sales are off');
  app.store.update(s => s.items.push('novo'));
  location.hash = '#/';
  await wait(20);
  app.go('');
  assert.equal(main(), 'Itensnovo');
});

test('another tab saving redraws the screen, except while the person types', async () => {
  await start();
  const notify = key => window.dispatchEvent(new window.StorageEvent('storage', { key }));
  localStorageSet({ items: ['x'] });
  notify('outra');
  assert.equal(main(), 'Itens');
  notify('modelo:data');
  assert.equal(main(), 'Itensx');
  const input = h('input');
  document.querySelector('main').append(input);
  input.focus();
  localStorageSet({ items: ['y'] });
  notify('modelo:data');
  assert.equal(main(), 'Itensx');
});
const localStorageSet = data => window.localStorage.setItem('modelo:data', JSON.stringify(data));

test('the settings of the page are read from the HTML', () => {
  page.close();
  page = openDom('<div id="app"></div>', { config: CONFIG });
  assert.deepEqual(readConfig(), CONFIG);
});

test('backup goes out and comes back, with the files of the product', async () => {
  let photos = ['foto'];
  const productFiles = {
    exportAll: async () => photos,
    importAll: async f => (photos = f),
    clear: async () => (photos = []),
  };
  const app = await start(CONFIG, { files: productFiles, settings: () => h('p', null, 'Do produto') });
  app.store.update(s => s.items.push('a'));
  app.go('ajustes');
  await until(() => main().includes('Backup'));
  assert.match(main(), /Do produto/);
  click('Baixar backup');
  await until(() => saved.length === 1);
  click('Enviar backup');
  await until(() => saved.length === 2);
  assert.match(saved[0].name, /^modelo-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const text = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(saved[0]);
  });
  click('Apagar meus dados deste aparelho');
  click('Cancelar');
  await wait(20);
  assert.deepEqual(app.store.get().items, ['a']);
  click('Apagar meus dados deste aparelho');
  click('Apagar tudo');
  await until(() => toasts().includes('Dados apagados'));
  assert.deepEqual([app.store.get().items, photos], [[], []]);
  assert.equal(await restore(app, text), '');
  assert.deepEqual([app.store.get().items, photos], [['a'], ['foto']]);
  assert.match(await restore(app, '{}'), /não é um backup/);
  app.store.update = () => false;
  assert.match(await restore(app, text), /não deixou salvar/);
});

test('restoring by file asks first and refuses what is not a backup', async () => {
  const app = await start();
  app.go('ajustes');
  await until(() => document.getElementById('restore-file'));
  const choose = async (content, answer, size) => {
    const input = document.getElementById('restore-file');
    const file = content === null ? undefined : { size: size ?? content.length, text: async () => content };
    Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
    input.dispatchEvent(new window.Event('change'));
    if (answer) click(answer);
    await wait(20);
  };
  const good = JSON.stringify({ app: 'modelo', version: 1, data: { items: ['r'] } });
  await choose(null);
  await choose(good, 'Cancelar');
  assert.deepEqual(app.store.get().items, []);
  await choose('x', 'Restaurar');
  assert.match(toasts(), /não é um backup válido/);
  await choose('x', 'Restaurar', 60_000_000);
  assert.match(toasts(), /grande demais/);
  await choose(good, 'Restaurar');
  assert.match(toasts(), /Backup restaurado/);
  assert.deepEqual(app.store.get().items, ['r']);
});

test('the paid version: limit, Pix, wrong key, right key and next visit', async () => {
  let app = await start(SALES);
  assert.match(main(), /Acabou.*R\$ 19,90, pagamento único/);
  app.go('ajustes');
  await until(() => main().includes('versão gratuita'));
  click('Conhecer a versão completa');
  await until(() => main().includes('Pagar com Pix'));
  assert.ok(document.querySelector('svg.qr'));
  click('Copiar código Pix');
  await until(() => toasts().includes('Use o QR Code'));
  let copied = '';
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => (copied = t) } });
  click('Copiar código Pix');
  await until(() => toasts().includes('Código copiado'));
  assert.match(copied, /540519\.90/);
  fill('Cole a chave aqui', 'errada');
  click('Ativar');
  await until(() => main().includes('Chave não reconhecida'));
  const key = await signLicense({ app: 'modelo', holder: 'Bia', date: '2027-01-02' }, privateJwk);
  fill('Cole a chave aqui', key);
  click('Ativar');
  await until(() => main().includes('licenciado para Bia'));
  page.close();
  page = openDom();
  window.localStorage.setItem('modelo:license', JSON.stringify({ text: key }));
  app = await start(SALES);
  assert.equal(app.plan.full, true);
  app.go('ajustes');
  await until(() => main().includes('licenciada para Bia'));
});

test('with a checkout address the payment happens there', async () => {
  const app = await start({ ...SALES, checkoutUrl: 'https://pay.example.com/x' });
  app.go('completa');
  await until(() => main().includes('página do vendedor'));
  const link = document.querySelector('a[target=_blank]');
  assert.deepEqual([link.href, link.rel], ['https://pay.example.com/x', 'noopener noreferrer']);
});

test('the legal pages open from the site or, in the Android app, from the public address', async () => {
  for (const siteUrl of ['/modelo', 'https://site.test/modelo']) {
    page.close();
    page = openDom();
    const app = await start({ ...CONFIG, siteUrl });
    app.go('ajustes');
    await until(() => main().includes('Privacidade'));
    const links = [...document.querySelectorAll('.links a')].map(a => a.getAttribute('href'));
    assert.deepEqual(links, [`${siteUrl}/privacidade/`, `${siteUrl}/termos/`]);
  }
});

test('the service worker is registered only where it exists', async () => {
  const calls = [];
  await import('../../src/ui/kit/offline.js?a');
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { register: (...a) => (calls.push(a), Promise.reject(new Error())) },
  });
  await import('../../src/ui/kit/offline.js?b');
  assert.deepEqual(calls, [['/modelo/sw.js', { scope: '/modelo/' }]]);
});

test('when the files of the product fail, the person is told', async () => {
  const fail = async () => {
    throw new Error('disk');
  };
  const app = await start(CONFIG, { files: { exportAll: fail, importAll: fail, clear: async () => {} } });
  app.go('ajustes');
  await until(() => main().includes('Backup'));
  click('Baixar backup');
  await until(() => toasts().includes('Não foi possível montar o backup'));
  const backup = JSON.stringify({ app: 'modelo', version: 1, data: { items: ['a'] } });
  assert.match(await restore(app, backup), /arquivos do backup, como fotos, não puderam/);
});

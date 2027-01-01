// Frame of the app: routes in the address hash, navigation, license and the "Ajustes" and "Versão completa" screens.
import { h, replace } from './dom.js';
import { createStore, safeStorage } from './store.js';
import { createPlan, readLicense } from '../../core/license.js';
import { settingsScreen } from './settings.js';
import { proScreen } from './pro.js';

/** "#/clientes/abc" -> { path: 'clientes', param: 'abc' } */
export function parseRoute(hash) {
  const [path = '', param = ''] = hash.replace(/^#\/?/, '').split('/');
  let decoded = '';
  try {
    decoded = decodeURIComponent(param);
  } catch {
    // Badly written address: the screen opens without the parameter.
  }
  return { path, param: decoded };
}

/** Settings the build writes in the page (scripts/build.js). */
export const readConfig = () => JSON.parse(document.getElementById('app-config').textContent);

/**
 * Starts the product. `product` has:
 * - parse(raw): valid state from anything;
 * - limits: what the free version allows, { name: quantity }; limitsText: the same in words;
 * - nav: [[path, label]]; screens: { path: context => element } ('' is the first one);
 * - sections (optional): { path: path of the menu item it belongs to }, so that the menu shows where the person is;
 * - files (optional): { exportAll, importAll, clear } for what lives outside the state, such as photos.
 */
export async function startApp(
  product,
  { root = document.getElementById('app'), config = readConfig(), storage = safeStorage() } = {}
) {
  const store = createStore({ key: `${config.slug}:data`, parse: product.parse, storage });
  const licenseStore = createStore({
    key: `${config.slug}:license`,
    parse: raw => ({ text: typeof raw?.text === 'string' ? raw.text : '' }),
    storage,
  });
  const context = { config, store, product, plan: null, license: null, param: '' };
  const verify = text => readLicense(text, { app: config.slug, publicJwk: config.licensePublicKey });
  const applyLicense = license => {
    context.license = license;
    context.plan = createPlan({ salesOn: config.salesOn, license, limits: product.limits });
  };
  applyLicense(await verify(licenseStore.get().text));

  /** Checks and keeps the key typed by the person. Returns whether it is valid. */
  context.activate = async text => {
    const license = await verify(text);
    if (!license) return false;
    licenseStore.update(state => (state.text = text.replace(/\s/g, '')));
    applyLicense(license);
    return true;
  };
  context.go = path => {
    const target = `#/${path}`;
    if (location.hash === target) context.render();
    else location.hash = target;
  };
  context.eraseAll = async () => {
    await product.files?.clear();
    store.clear();
    licenseStore.clear();
    applyLicense(null);
  };

  const screens = { ...product.screens, ajustes: settingsScreen };
  if (config.salesOn) screens.completa = proScreen;
  const nav = h('nav', { class: 'app-nav', 'aria-label': 'Principal' });
  const main = h('main', { id: 'conteudo', tabindex: '-1' });
  replace(root, nav, main);

  context.render = ({ focus = false } = {}) => {
    const { path, param } = parseRoute(location.hash);
    const known = Object.hasOwn(screens, path) ? path : '';
    context.param = param;
    const section = { completa: 'ajustes', ...product.sections }[known] ?? known;
    replace(
      nav,
      [...product.nav, ['ajustes', 'Ajustes']].map(([target, label]) =>
        h(
          'a',
          { href: `#/${target}`, 'aria-current': target === section ? (target === known ? 'page' : 'true') : null },
          label
        )
      )
    );
    replace(main, screens[known](context));
    const heading = main.querySelector('h1');
    document.title = heading ? `${heading.textContent} | ${config.name}` : config.name;
    if (focus) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
  };
  window.addEventListener('hashchange', () => context.render({ focus: true }));
  window.addEventListener('storage', event => {
    if (event.key !== `${config.slug}:data`) return;
    store.reload();
    // Another tab saved: redraw, unless the person is in the middle of typing here.
    if (!main.contains(document.activeElement) || document.activeElement === main) context.render();
  });
  context.render();
  root.dataset.ready = '1';
  return context;
}

/** Notice shown where the free version ends. */
export const limitNotice = ({ config }, text) =>
  h(
    'div',
    { class: 'notice', role: 'note' },
    h('p', null, text),
    h(
      'a',
      { class: 'button primary', href: '#/completa' },
      `Ver a versão completa (R$ ${config.price}, pagamento único)`
    )
  );

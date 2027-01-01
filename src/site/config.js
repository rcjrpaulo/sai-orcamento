// Reads and checks site.config.json. A wrong value stops the build instead of going live.
import { parseNumber } from '../core/money.js';
import { isPixKey } from '../core/pix.js';

const isHttps = text => {
  try {
    return new URL(text).protocol === 'https:';
  } catch {
    return false;
  }
};
const RULES = [
  ['name', v => typeof v === 'string' && v.trim().length > 0],
  ['slug', v => /^[a-z0-9-]+$/.test(v)],
  ['baseUrl', v => isHttps(v) && !v.endsWith('/')],
  ['basePath', v => v === '' || /^\/[a-z0-9-]+$/.test(v)],
  ['sourceUrl', v => v === '' || isHttps(v)],
  ['androidId', v => /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v)],
  ['themeColor', v => /^#[0-9a-f]{6}$/i.test(v)],
  ['backgroundColor', v => /^#[0-9a-f]{6}$/i.test(v)],
  ['darkBackgroundColor', v => /^#[0-9a-f]{6}$/i.test(v)],
  ['contactEmail', v => v === '' || /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v)],
  ['price', v => parseNumber(v) > 0],
  ['checkoutUrl', v => v === '' || isHttps(v)],
  ['pix', v => v && (v.key === '' || (isPixKey(v.key) && Boolean(v.name) && Boolean(v.city)))],
];

/**
 * Sales only turn on with everything the law asks of who sells online (Decree 7,962/2013: name, document, address
 * and contact), a way to pay and the public key that checks the license.
 */
export function salesProblems(config) {
  const { seller } = config;
  return [
    [config.pix.key || config.checkoutUrl, 'pix.key or checkoutUrl'],
    [config.contactEmail, 'contactEmail'],
    [seller.name && seller.document && seller.address, 'seller (name, document and address)'],
    [config.licensePublicKey, 'licensePublicKey'],
  ]
    .filter(([present]) => !present)
    .map(([, label]) => label);
}

/** platform: "web" (site with basePath) or "android" (only the app, packaged inside the APK, with nothing for sale). */
export function resolveConfig(raw, platform = 'web') {
  const wrong = RULES.filter(([name, rule]) => !rule(raw[name])).map(([name]) => name);
  if (wrong.length) throw new Error(`site.config.json: invalid value in ${wrong.join(', ')}`);
  const android = platform === 'android';
  return {
    ...raw,
    platform,
    basePath: android ? '' : raw.basePath,
    salesOn: !android && salesProblems(raw).length === 0,
  };
}

/** What goes to the browser. The Pix key only goes when it is for sale. */
export function browserConfig(config) {
  const { name, slug, baseUrl, basePath, platform, salesOn, price, contactEmail, checkoutUrl, pix, licensePublicKey } =
    config;
  const sale = salesOn ? { price, contactEmail, checkoutUrl, pix, licensePublicKey } : {};
  const siteUrl = platform === 'android' ? baseUrl : basePath;
  return { name, slug, siteUrl, platform, salesOn, ...sale };
}

// Site generation, checks, configuration and the license tool, as on the command line.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { createSite, main, readContent, root } from '../../scripts/build.js';
import { checkSite } from '../../scripts/check.js';
import { createKeys, issue } from '../../scripts/license.js';
import { readLicense } from '../../src/core/license.js';
import { browserConfig, resolveConfig, salesProblems } from '../../src/site/config.js';
import { nginx } from '../../src/site/files.js';
import { parseContent, render } from '../../src/site/template.js';

const temporary = mkdtempSync(join(tmpdir(), 'site-'));
after(() => rmSync(temporary, { recursive: true, force: true }));
const raw = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const FOR_SALE = {
  ...raw,
  contactEmail: 'a@b.com',
  checkoutUrl: 'https://pay.example.com/x',
  seller: { name: 'Ana Vendedora', document: 'CNPJ 00.000.000/0001-00', address: 'Rua A, 1' },
  licensePublicKey: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
};
const generate = (name, config = raw, argv = []) => {
  const output = join(temporary, name);
  const file = join(temporary, `${name}.json`);
  writeFileSync(file, JSON.stringify(config));
  const lines = main({ argv, env: { OUTPUT: output, SITE_CONFIG: file, BUILD_DATE: '2027-01-02' } });
  return { output, lines, read: path => readFileSync(join(output, path), 'utf8') };
};
const site = generate('site');

test('the generated site has no problem and keeps everything for offline use', () => {
  assert.deepEqual(checkSite(site.output, raw.basePath), []);
  assert.match(site.lines.join('\n'), /Sales are off/);
  assert.match(site.read('privacidade/index.html'), /Versão de 02\/01\/2027/);
  const manifest = JSON.parse(site.read('manifest.webmanifest'));
  assert.equal(manifest.start_url, `${raw.basePath}/app/`);
  assert.ok(!existsSync(join(site.output, '.well-known/security.txt')));
  assert.equal(
    (site.read('sitemap.xml').match(/<loc>/g) ?? []).length,
    readContent().guides.length + readContent().pages.length + 3
  );
});

test('without the sale data, no page speaks of buying and nothing of it goes to the browser', () => {
  const settings = JSON.parse(/id="app-config">(.*?)<\/script>/.exec(site.read('app/index.html'))[1]);
  assert.equal(settings.salesOn, false);
  assert.ok(!('pix' in settings));
  assert.match(site.read('termos/index.html'), /todos os recursos são gratuitos/);
});

test('with the sale data, terms, privacy and contact show what the law asks', () => {
  const sale = generate('sale', FOR_SALE);
  assert.deepEqual(checkSite(sale.output, raw.basePath), []);
  assert.ok(!sale.lines.join('\n').includes('Sales are off'));
  assert.match(sale.read('termos/index.html'), /Ana Vendedora, CNPJ 00\.000\.000\/0001-00, Rua A, 1.*a@b\.com/s);
  assert.match(sale.read('termos/index.html'), /art\. 49/);
  assert.match(sale.read('.well-known/security.txt'), /Expires: 2028-01-02T/);
  assert.match(sale.read('app/index.html'), /"salesOn":true/);
});

test('the Android package has only the app, with nothing for sale', () => {
  const android = generate('android', FOR_SALE, ['--android']);
  const html = android.read('index.html');
  assert.match(html, /"siteUrl":"https:[^"]+","platform":"android","salesOn":false/);
  assert.match(html, /src="\/js\/ui\/main\.js"/);
  assert.ok(!html.includes('offline.js') && !html.includes('pay.example.com'));
  assert.ok(!existsSync(join(android.output, 'sw.js')));
});

test('a wrong date or missing icons are noticed', () => {
  assert.throws(() => main({ env: { BUILD_DATE: '2027-02-30' } }), /not a date/);
  const lines = main({ argv: ['--android'] });
  assert.match(lines[0], /1 page\(s\) in dist-android/);
  assert.match(main()[0], /in dist$/);
});

test('wrong configuration stops the build', () => {
  assert.throws(
    () =>
      resolveConfig({
        ...raw,
        baseUrl: 'http://x.com',
        price: 'grátis',
        checkoutUrl: 'javascript:alert(1)',
        contactEmail: '"><script>',
      }),
    /baseUrl, contactEmail, price, checkoutUrl/
  );
  assert.throws(() => resolveConfig({ ...raw, pix: { key: 'x', name: '', city: '' } }), /pix/);
  const pix = { key: 'a@b.com', name: 'Ana', city: 'Recife' };
  assert.equal(resolveConfig({ ...FOR_SALE, checkoutUrl: '', pix }).salesOn, true);
  assert.equal(salesProblems({ ...raw, licensePublicKey: null }).length, 4);
  assert.equal(browserConfig(resolveConfig(FOR_SALE)).checkoutUrl, FOR_SALE.checkoutUrl);
  assert.match(nginx(createSite(raw, 'web', '2027-01-02')), new RegExp(`location ${raw.basePath}/`));
});

test('content: blocks, escaping and mistakes', () => {
  const scope = { variables: { name: '<b>' }, flags: { a: true, b: '' }, link: path => `/x${path}`, file: 'f' };
  assert.equal(
    render('{{#a}}1{{/a}}{{^a}}2{{/a}}{{#b}}3{{/b}}{{^b}}4{{/b}}{{name}}{{link:/c/}}', scope),
    '14&lt;b&gt;/x/c/'
  );
  assert.throws(() => render('{{outro}}', scope), /f: unknown name {{outro}}/);
  assert.throws(() => render('{{#toString}}{{/toString}}', scope), /unknown name/);
  assert.throws(() => parseContent('x', 'f'), /no front matter/);
  assert.throws(() => parseContent('---\nabc\n---\n', 'f'), /invalid front matter line/);
  assert.throws(() => parseContent('---\ntitle: a\n---\n', 'f'), /missing "description"/);
});

test('the check finds each kind of problem', () => {
  const folder = join(temporary, 'broken');
  const break_ = change => {
    rmSync(folder, { recursive: true, force: true });
    cpSync(site.output, folder, { recursive: true });
    const file = join(folder, 'sobre/index.html');
    writeFileSync(file, change(readFileSync(file, 'utf8')));
    return checkSite(folder, raw.basePath).join('\n');
  };
  const insert = html => text => text.replace('</article>', `${html}</article>`);
  const base = raw.basePath;
  const cases = [
    [insert(`<a href="${base}/nada/">x</a>`), /broken link/],
    [insert(`<a href="${base}/#nada">x</a>`), /anchor does not exist/],
    [insert('<a href="#nada">x</a>'), /anchor does not exist/],
    [insert('<a href="/outro/">x</a>'), /outside the basePath/],
    [insert('<a href="http://x.com" rel="noopener noreferrer">x</a>'), /without https/],
    [insert('<a href="https://x.com">x</a>'), /noopener/],
    [insert(`<img src="${base}/x.png" alt="">`), /missing file/],
    [insert('<img src="https://x.com/a.png" alt="">'), /another site/],
    [insert('<p onclick="x()">x</p>'), /inline event/],
    [insert('<p style="color:red">x</p>'), /inline style/],
    [insert('<iframe></iframe>'), /embedded/],
    [insert('<script>x</script>'), /inline script/],
    [insert('<a href="javascript:x">x</a>'), /javascript:/],
    [insert('{{x'), /leftover/],
    [insert('<h1>x</h1>'), /exactly one <h1>/],
    [html => html.replace(' lang="pt-BR"', ''), /lang/],
    [html => html.replace(/<title>.*<\/title>/, ''), /no <title>/],
    [html => html.replace(/<meta name="description"[^>]*>/, ''), /no description/],
    [html => html.replace(/(name="description" content=")/, '$1' + 'x'.repeat(201)), /over 200/],
    [html => html.replace(/property="og:image"/, ''), /Open Graph/],
    [html => html.replace('script-src', 'script-src https:'), /Content-Security-Policy/],
    [
      html => html.replace(/<title>.*<\/title>/, /<title>.*<\/title>/.exec(site.read('contato/index.html'))[0]),
      /title repeated/,
    ],
  ];
  for (const [change, expected] of cases) assert.match(break_(change), expected);
  break_(html => html);
  rmSync(join(folder, 'images/og.png'));
  rmSync(join(folder, 'css/site.css'));
  assert.match(
    checkSite(folder, base).join('\n'),
    /missing file: images\/og\.png[\s\S]*sw\.js keeps a file that does not exist: css\/site\.css/
  );
  rmSync(join(folder, 'sw.js'));
  assert.match(checkSite(folder, base).join('\n'), /missing file: sw\.js/);
});

/** Runs the generated service worker with a stand-in for the browser. */
function runWorker(source, { names = [] } = {}) {
  const handlers = {};
  const log = { added: [], deleted: [], fetched: [] };
  const cache = {
    addAll: async list => log.added.push(...list.map(r => r.url)),
    match: async r => (log.added.includes(new URL(r.url).pathname) ? 'saved' : undefined),
  };
  const self = {
    addEventListener: (type, fn) => (handlers[type] = fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    location: { origin: 'https://a.test' },
  };
  vm.runInNewContext(source, {
    self,
    URL,
    Request: class {
      constructor(url) {
        this.url = url;
      }
    },
    caches: { open: async () => cache, keys: async () => names, delete: async n => log.deleted.push(n) },
    fetch: async r => (log.fetched.push(r.url), 'network'),
  });
  const fire = async (type, event = {}) => {
    let result;
    handlers[type]({ ...event, waitUntil: p => (result = p), respondWith: p => (result = p) });
    return result;
  };
  return { log, fire };
}

test('the service worker keeps the app, drops only its old versions and ignores other sites', async () => {
  const source = site.read('sw.js');
  const current = /CACHE = '(.*?)'/.exec(source)[1];
  const { log, fire } = runWorker(source, { names: [current, `${raw.slug}-antigo`, 'outro-app'] });
  await fire('install');
  await fire('activate');
  assert.deepEqual(log.deleted, [`${raw.slug}-antigo`]);
  const get = (url, method = 'GET') => fire('fetch', { request: { url, method } });
  assert.equal(await get(`https://a.test${raw.basePath}/app/`), 'saved');
  assert.equal(await get(`https://a.test${raw.basePath}/nada`), 'network');
  assert.equal(await get('https://b.test/'), undefined);
  assert.equal(await get(`https://a.test${raw.basePath}/app/`, 'POST'), undefined);
});

test('the license tool keeps the private key outside the repository and out of sight', async () => {
  const folder = join(temporary, 'keys');
  const { file, publicJwk } = await createKeys(folder);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.ok(!('d' in publicJwk));
  await assert.rejects(createKeys(folder), /already exists/);
  await assert.rejects(createKeys(join(root, 'keys')), /outside the repository/);
  const text = await issue('  Ana  ', { app: raw.slug, keyFile: file, date: '2027-01-02' });
  assert.deepEqual(await readLicense(text, { app: raw.slug, publicJwk }), { holder: 'Ana', date: '2027-01-02' });
  assert.ok(await issue('Ana', { app: raw.slug, keyFile: file }));
  await assert.rejects(issue(' ', { app: raw.slug, keyFile: file }), /Inform the name/);
});

// Generates the site in dist/ (default) or the app that goes inside the Android package in dist-android/ (--android).
// BUILD_DATE=YYYY-MM-DD fixes the date; SITE_CONFIG=file.json uses another configuration (tests and e2e).
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, isIsoDate, localIso } from '../src/core/dates.js';
import { resolveConfig, salesProblems } from '../src/site/config.js';
import { renderPage } from '../src/site/layout.js';
import { appPage, notFoundPage, sitePages } from '../src/site/pages.js';
import { parseContent } from '../src/site/template.js';
import * as files from '../src/site/files.js';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readText = path => readFileSync(join(root, path), 'utf8');

const readFolder = folder =>
  readdirSync(join(root, folder))
    .filter(name => name.endsWith('.html'))
    .sort()
    .map(name => ({ slug: name.slice(0, -5), ...parseContent(readText(`${folder}/${name}`), `${folder}/${name}`) }));

export function readContent() {
  return {
    home: parseContent(readText('content/home.html'), 'content/home.html'),
    faq: JSON.parse(readText('content/faq.json')),
    guides: readFolder('content/guides'),
    pages: readFolder('content/pages'),
  };
}

export function createSite(rawConfig, platform, today) {
  const config = resolveConfig(rawConfig, platform);
  return {
    config,
    today,
    link: path => config.basePath + path,
    absolute: path => config.baseUrl + path,
  };
}

export const listFiles = folder =>
  readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();

/** Browser code, styles and images, the same for the site and for the Android app. */
function copyAssets(output) {
  for (const layer of ['core', 'domain', 'ui'])
    cpSync(join(root, 'src', layer), join(output, 'js', layer), { recursive: true });
  cpSync(join(root, 'src/css'), join(output, 'css'), { recursive: true });
  cpSync(join(root, 'src/assets'), join(output, 'images'), { recursive: true });
}

function contentHash(output, names) {
  const hash = createHash('sha256');
  names.forEach(name => hash.update(name).update(readFileSync(join(output, name))));
  return hash.digest('hex').slice(0, 12);
}

export function build({ platform = 'web', output, rawConfig, today }) {
  const site = createSite(rawConfig, platform, today);
  rmSync(output, { recursive: true, force: true });
  copyAssets(output);
  const write = (path, text) => {
    mkdirSync(dirname(join(output, path)), { recursive: true });
    writeFileSync(join(output, path), text);
  };
  const writePage = page =>
    write(page.path.endsWith('/') ? `${page.path}index.html` : page.path, renderPage(site, page));
  if (platform === 'android') {
    writePage(appPage(site, '/'));
    write('manifest.webmanifest', files.manifest(site));
    return { pages: 1, site };
  }
  const content = readContent();
  site.config.description = content.home.meta.description.replaceAll('{{name}}', site.config.name);
  const pages = sitePages(site, content);
  [...pages, notFoundPage(site)].forEach(writePage);
  write('manifest.webmanifest', files.manifest(site));
  write('sitemap.xml', files.sitemap(site, pages));
  write('robots.txt', files.robots(site));
  write('_headers', files.headers());
  if (site.config.contactEmail) write('.well-known/security.txt', files.securityTxt(site, addDays(today, 365)));
  const offline = listFiles(output).filter(
    name => /\.(html|js|css|svg|webmanifest)$|icon-/.test(name) && name !== '404.html'
  );
  const urls = offline.map(name => site.link('/' + name.replace(/(^|\/)index\.html$/, '$1')));
  write('sw.js', files.serviceWorker(site, urls, contentHash(output, offline)));
  return { pages: pages.length, site };
}

/** Command line. Returns the lines to print. */
export function main({ argv = [], env = {} } = {}) {
  const platform = argv.includes('--android') ? 'android' : 'web';
  const today = env.BUILD_DATE || localIso();
  if (!isIsoDate(today)) throw new Error(`BUILD_DATE is not a date: ${today}`);
  const output = env.OUTPUT || join(root, platform === 'android' ? 'dist-android' : 'dist');
  const rawConfig = JSON.parse(readFileSync(env.SITE_CONFIG || join(root, 'site.config.json'), 'utf8'));
  const { pages, site } = build({ platform, output, rawConfig, today });
  const lines = [`${pages} page(s) in ${relative(root, output) || output}`];
  if (platform === 'web') {
    mkdirSync(join(root, 'deploy'), { recursive: true });
    if (!env.OUTPUT) writeFileSync(join(root, 'deploy/nginx.conf'), files.nginx(site));
    if (!site.config.salesOn)
      lines.push(
        `Sales are off (everything is free). Missing in site.config.json: ${salesProblems(rawConfig).join('; ')}`
      );
  }
  if (!existsSync(join(output, 'images/icon-512.png'))) lines.push('Icons are missing: run "npm run images".');
  return lines;
}

/* c8 ignore next 2 -- entry point of the command line, exercised by every "npm run build" */
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(main({ argv: process.argv.slice(2), env: process.env }).join('\n'));

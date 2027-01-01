// Checks dist/: links, anchors, SEO, CSP and the list of files the service worker keeps. Usage: npm run check
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles, root } from './build.js';

const unescapeHtml = text =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const first = (html, pattern) => unescapeHtml(pattern.exec(html)?.[1] ?? '');

/** Rules one page must follow on its own. Each returns the problem or a falsy value. */
const PAGE_RULES = [
  html => !/<html lang="pt-BR"/.test(html) && 'no lang="pt-BR"',
  html => !first(html, /<title>([^<]*)<\/title>/).trim() && 'no <title>',
  html => !first(html, /<meta name="description" content="([^"]*)">/).trim() && 'no description',
  html => first(html, /<meta name="description" content="([^"]*)">/).length > 200 && 'description over 200 characters',
  html => (html.match(/<h1[\s>]/g) ?? []).length !== 1 && 'must have exactly one <h1>',
  html => !/property="og:image"/.test(html) && 'no Open Graph image',
  html => {
    const csp = first(html, /http-equiv="Content-Security-Policy" content="([^"]+)"/);
    const complete = ["default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'self'"].every(d =>
      csp.includes(d)
    );
    return (!complete || /unsafe|https?:/.test(csp)) && 'weak or missing Content-Security-Policy';
  },
  html => /<[a-z][^>]*\son[a-z]+\s*=/i.test(html) && 'inline event attribute',
  html => /<[a-z][^>]*\sstyle\s*=|<style\b/i.test(html) && 'inline style (the CSP blocks it)',
  html => /<(iframe|object|embed)\b/i.test(html) && 'embedded content',
  html => /<script(?![^>]*\b(src=|type="application\/(ld\+)?json"))/.test(html) && 'inline script',
  html => /(href|src)="(javascript|data|vbscript):/i.test(html) && 'javascript:/data: address',
  html =>
    /<(img|script|link)[^>]*\b(src|href)="(https?:)?\/\//.test(html.replace(/<link rel="canonical"[^>]*>/g, '')) &&
    'resource from another site',
  html => /\{\{|undefined|\[object /.test(html) && 'leftover of the template',
];

/** "/base/guias/" -> "guias/index.html" */
const toFile = (path, base) => path.slice(base.length + 1).replace(/(^|\/)$/, '$1index.html');

function checkExternal(href, attributes) {
  if (!href.startsWith('https:')) return `external link without https: ${href}`;
  return !/noopener noreferrer/.test(attributes) && `external link without rel="noopener noreferrer": ${href}`;
}

function checkInternal(href, { name, pages, exists, base }) {
  const [path, anchor] = href.split('#');
  if (path && !path.startsWith(`${base}/`)) return `link outside the basePath: ${href}`;
  const target = path ? toFile(path, base) : name;
  if (!exists(target)) return `broken link: ${href}`;
  const isRoute = !anchor || anchor.startsWith('/'); // "#/clientes" is a screen of the app
  return !isRoute && !pages.get(target)?.includes(`id="${anchor}"`) && `anchor does not exist: ${href}`;
}

function checkLinks(name, html, site) {
  const problems = [];
  for (const [, attributes] of html.matchAll(/<a\b([^>]*)>/g)) {
    const href = first(attributes, /href="([^"]*)"/);
    if (href.startsWith('mailto:')) continue;
    problems.push(/^https?:/.test(href) ? checkExternal(href, attributes) : checkInternal(href, { name, ...site }));
  }
  for (const [, source] of html.matchAll(/<(?:img|script|link)\b[^>]*\b(?:src|href)="(\/[^"]*)"/g))
    problems.push(!site.exists(toFile(source, site.base)) && `missing file: ${source}`);
  return problems.filter(Boolean);
}

function findRepeated(pages, pattern, label) {
  const seen = new Map();
  const problems = [];
  for (const [name, html] of pages) {
    if (/content="noindex/.test(html)) continue;
    const value = first(html, pattern);
    if (seen.has(value)) problems.push(`${name}: ${label} repeated in ${seen.get(value)}`);
    seen.set(value, name);
  }
  return problems;
}

/** Returns the list of problems (empty = fine). */
export function checkSite(folder, base) {
  const names = listFiles(folder);
  const exists = name => names.includes(name);
  const pages = new Map(names.filter(n => n.endsWith('.html')).map(n => [n, readFileSync(join(folder, n), 'utf8')]));
  const problems = [];
  for (const [name, html] of pages) {
    PAGE_RULES.forEach(rule => {
      const problem = rule(html);
      if (problem) problems.push(`${name}: ${problem}`);
    });
    checkLinks(name, html, { pages, exists, base }).forEach(problem => problems.push(`${name}: ${problem}`));
  }
  problems.push(...findRepeated(pages, /<title>([^<]*)<\/title>/, 'title'));
  problems.push(...findRepeated(pages, /<meta name="description" content="([^"]*)">/, 'description'));
  for (const name of [
    'sitemap.xml',
    'robots.txt',
    'sw.js',
    'manifest.webmanifest',
    'images/og.png',
    'images/icon-512.png',
  ])
    if (!exists(name)) problems.push(`missing file: ${name}`);
  if (exists('sw.js')) {
    const kept = JSON.parse(/FILES = (\[.*?\]);/.exec(readFileSync(join(folder, 'sw.js'), 'utf8'))[1]);
    kept
      .map(url => toFile(url, base))
      .filter(name => !exists(name))
      .forEach(name => problems.push(`sw.js keeps a file that does not exist: ${name}`));
  }
  return problems;
}

/* c8 ignore start -- entry point of the command line, exercised by every "npm run check" */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { basePath } = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
  const folder = join(root, 'dist');
  const problems = existsSync(folder) ? checkSite(folder, basePath) : ['dist/ does not exist: run "npm run build"'];
  problems.forEach(problem => console.error(problem));
  console.log(problems.length ? `${problems.length} problem(s)` : `OK: ${listFiles(folder).length} files checked`);
  process.exitCode = problems.length ? 1 : 0;
}
/* c8 ignore stop */

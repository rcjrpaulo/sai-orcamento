// Frame of every page: <head> with SEO and security, header, breadcrumbs and footer.
import { esc } from '../core/text.js';

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const jsonLd = data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

function breadcrumbs(site, page) {
  if (!page.trail) return { html: '', ld: [] };
  const items = [['/', 'Início'], ...page.trail, [page.path, page.heading]];
  const html = items.map(([path, name], i) =>
    i === items.length - 1
      ? `<li aria-current="page">${esc(name)}</li>`
      : `<li><a href="${site.link(path)}">${esc(name)}</a></li>`
  );
  const itemListElement = items.map(([path, name], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: site.absolute(path),
  }));
  return {
    html: `<nav class="breadcrumbs" aria-label="Você está em"><ol>${html.join('')}</ol></nav>`,
    ld: [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement }],
  };
}

function head(site, page) {
  const { config } = site;
  const title = page.path === '/' ? page.title : `${page.title} | ${config.name}`;
  const image = site.absolute('/images/og.png');
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${esc(CSP)}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(page.description)}">
<link rel="canonical" href="${esc(site.absolute(page.path))}">
${page.noindex ? '<meta name="robots" content="noindex, follow">\n' : ''}<meta name="theme-color" content="${config.themeColor}">
<meta property="og:type" content="${page.article ? 'article' : 'website'}">
<meta property="og:site_name" content="${esc(config.name)}">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${esc(site.absolute(page.path))}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${site.link('/images/logo.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${site.link('/images/apple-touch-icon.png')}">
<link rel="manifest" href="${site.link('/manifest.webmanifest')}">
<link rel="stylesheet" href="${site.link('/css/theme.css')}">
<link rel="stylesheet" href="${site.link('/css/site.css')}">`;
}

/**
 * page: { path, title, description, heading, body, trail, jsonld, noindex, article, scripts, app }.
 * `app` pages have no site header or footer: the whole screen belongs to the tool.
 */
export function renderPage(site, page) {
  const { config } = site;
  const crumbs = breadcrumbs(site, page);
  const scripts = [...(page.scripts ?? []), ...(config.platform === 'web' ? ['/js/ui/kit/offline.js'] : [])];
  const logo = `<a class="brand" href="${site.link('/')}"><img src="${site.link('/images/logo.svg')}" alt="" width="32" height="32"><span>${esc(config.name)}</span></a>`;
  const header = `<header class="site-header"><div class="container">${logo}<nav aria-label="Site"><a href="${site.link('/guias/')}">Guias</a><a class="button primary" href="${site.link('/app/')}">Abrir o app</a></nav></div></header>`;
  const links = [
    ['/app/', 'Abrir o app'],
    ['/guias/', 'Guias'],
    ['/sobre/', 'Sobre'],
    ['/contato/', 'Contato'],
    ['/privacidade/', 'Política de privacidade'],
    ['/termos/', 'Termos de uso'],
  ].map(([path, label]) => `<a href="${site.link(path)}">${label}</a>`);
  const footer = `<footer class="site-footer"><div class="container"><nav aria-label="Rodapé">${links.join('')}</nav><p>${esc(config.name)}: sem cadastro, sem anúncio, e seus dados ficam no seu aparelho.</p></div></footer>`;
  const appBar = config.platform === 'web' ? `<header class="app-bar">${logo}</header>` : '';
  const body = page.app
    ? `${appBar}${page.body}`
    : `${header}<main id="conteudo" class="container">${crumbs.html}${page.body}</main>${footer}`;
  return `<!DOCTYPE html>
<html lang="pt-BR" data-base="${config.basePath}" data-platform="${config.platform}">
<head>
${head(site, page)}
${[...(page.jsonld ?? []), ...crumbs.ld].map(jsonLd).join('\n')}
${scripts.map(path => `<script type="module" src="${site.link(path)}"></script>`).join('\n')}
</head>
<body class="${page.app ? 'is-app' : 'is-site'}">
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
${body}
</body>
</html>
`;
}

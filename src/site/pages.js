// List of pages of the site. Each one is data; layout.js turns it into HTML.
import { esc } from '../core/text.js';
import { brDate } from '../core/dates.js';
import { browserConfig } from './config.js';
import { render } from './template.js';

const organization = ({ config, absolute }) => ({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: config.name,
  url: absolute('/'),
  applicationCategory: config.category,
  operatingSystem: 'Web, Android',
  inLanguage: 'pt-BR',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
});

const faqHtml = faq =>
  `<section class="faq"><h2>Perguntas frequentes</h2>${faq.map(({ question, answer }) => `<details><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join('')}</section>`;

const faqLd = faq => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: { '@type': 'Answer', text: answer },
  })),
});

/** The tool itself. In the Android package it is the only page, at the root. */
export function appPage(site, path = '/app/') {
  const settings = JSON.stringify(browserConfig(site.config)).replace(/</g, '\\u003c');
  return {
    path,
    title: 'App',
    description: `Use o ${site.config.name} direto no navegador: sem cadastro e mesmo sem internet.`,
    app: true,
    scripts: ['/js/ui/main.js'],
    body: `<div id="app" class="app"><main id="conteudo"><h1>${esc(site.config.name)}</h1><p>Carregando…</p><noscript><p>Este app precisa de JavaScript para funcionar.</p></noscript></main></div>
<script type="application/json" id="app-config">${settings}</script>`,
  };
}

/** content: { home, guides: [{ slug, meta, body }], pages: [{ slug, meta, body }], faq } */
export function sitePages(site, content) {
  const { config } = site;
  const scope = {
    link: site.link,
    variables: {
      name: config.name,
      price: config.price,
      contactEmail: config.contactEmail,
      slug: config.slug,
      today: brDate(site.today),
      sourceUrl: config.sourceUrl,
      sellerName: config.seller.name,
      sellerDocument: config.seller.document,
      sellerAddress: config.seller.address,
    },
    flags: { sales: config.salesOn, contact: config.contactEmail, source: config.sourceUrl },
  };
  const html = ({ body }, file) => render(body, { ...scope, file });
  // The layout escapes the metadata, so here {{name}} enters as it is.
  const plainText = meta =>
    Object.fromEntries(Object.entries(meta).map(([key, text]) => [key, text.replaceAll('{{name}}', config.name)]));
  const home = {
    path: '/',
    ...plainText(content.home.meta),
    heading: config.name,
    body: html(content.home, 'home') + faqHtml(content.faq),
    jsonld: [organization(site), faqLd(content.faq)],
  };
  const guides = content.guides.map(guide => ({
    path: `/guias/${guide.slug}/`,
    ...plainText(guide.meta),
    heading: guide.meta.title,
    article: true,
    trail: [['/guias/', 'Guias']],
    body: `<article class="prose"><h1>${esc(guide.meta.title)}</h1>${html(guide, guide.slug)}<p class="cta"><a class="button primary" href="${site.link('/app/')}">Abrir o ${esc(config.name)}</a></p></article>`,
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: guide.meta.title,
        description: guide.meta.description,
        inLanguage: 'pt-BR',
        author: { '@type': 'Organization', name: `Equipe ${config.name}` },
      },
    ],
  }));
  const list = guides.map(
    g =>
      `<li><a href="${site.link(g.path)}"><strong>${esc(g.title)}</strong><span>${esc(g.description)}</span></a></li>`
  );
  const index = {
    path: '/guias/',
    title: 'Guias',
    heading: 'Guias',
    description: `Guias práticos do ${config.name}, em linguagem simples.`,
    trail: [],
    body: `<h1>Guias</h1><ul class="guide-list">${list.join('')}</ul>`,
  };
  const pages = content.pages.map(page => ({
    path: `/${page.slug}/`,
    ...plainText(page.meta),
    heading: page.meta.title,
    trail: [],
    body: `<article class="prose"><h1>${esc(page.meta.title)}</h1>${html(page, page.slug)}</article>`,
  }));
  return [home, appPage(site), index, ...guides, ...pages];
}

export const notFoundPage = site => ({
  path: '/404.html',
  title: 'Página não encontrada',
  description: 'O endereço não existe ou mudou.',
  noindex: true,
  body: `<h1>Página não encontrada</h1><p>O endereço não existe ou mudou.</p><p><a class="button primary" href="${site.link('/')}">Ir para o início</a></p>`,
});

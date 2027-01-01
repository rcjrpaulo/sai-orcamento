// What a service provider does: business data, quote, PDF, approval, deposit receipt and the month.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, ORIGIN, check, click, content, fill, fits, openApp, openTab } from './support.js';

const ATTACK = '<img src=x onerror=alert(1)>';
const has = async (tab, name, text) => check(name, (await content(tab)).includes(text), await content(tab));
const fileOf = async (tab, button) => {
  await tab.evaluate(() => (window.lastFile = null));
  await click(tab, button);
  await tab.waitForFunction(() => window.lastFile);
  return Buffer.from(await tab.evaluate(() => window.lastFile), 'latin1');
};
/** Keeps the bytes of the files the app hands over, instead of looking for them in the downloads folder. */
const watchFiles = tab =>
  tab.evaluateOnNewDocument(() => {
    const original = URL.createObjectURL;
    URL.createObjectURL = blob => {
      blob.arrayBuffer().then(buffer => {
        window.lastFile = Array.from(new Uint8Array(buffer), byte => String.fromCharCode(byte)).join('');
      });
      return original.call(URL, blob);
    };
    Object.defineProperty(navigator, 'canShare', { value: undefined });
  });
const savePdf = (name, bytes) => process.env.SHOTS && writeFileSync(join(process.env.SHOTS, name), bytes);

async function business(tab, shot) {
  await openApp(tab);
  await has(tab, 'the empty state teaches the first step', 'Seu primeiro orçamento sai em um minuto');
  await shot(tab, 'home-empty');
  await openApp(tab, 'negocio');
  await fill(tab, 'Seu nome ou nome do negócio', 'Elétrica do Bairro');
  await fill(tab, 'Telefone', '(81) 90000-0000');
  await fill(tab, 'Cidade', 'Recife');
  await fill(tab, 'Chave Pix (opcional)', '81900000000');
  await click(tab, 'Guardar');
  await has(tab, 'a cell phone without +55 is refused as a Pix key', 'escreva com +55');
  await fill(tab, 'Chave Pix (opcional)', 'eletrica@example.com');
  await fill(tab, 'Formas de pagamento que você aceita', 'Pix, dinheiro ou cartão de débito');
  await tab.click('.swatch[aria-label="Azul"]');
  await tab.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 600 });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#f4bd1c';
    pen.beginPath();
    pen.arc(450, 300, 280, 0, 7);
    pen.fill();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'logo.png', { type: 'image/png' }));
    const input = document.getElementById('logo-file');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  });
  await tab.waitForSelector('.letterhead img');
  await shot(tab, 'business');
  await click(tab, 'Guardar');
}

async function item(tab, kind, description, quantity, unit, price) {
  await fill(tab, 'Tipo', kind);
  await fill(tab, 'Descrição', description);
  await fill(tab, 'Quantidade', quantity);
  await fill(tab, 'Unidade', unit);
  await fill(tab, 'Preço por unidade', price);
}

async function quote(tab, shot) {
  await click(tab, 'Fazer orçamento');
  await fill(tab, 'Nome do cliente', ATTACK);
  await fill(tab, 'WhatsApp do cliente', '(81) 90000-0001');
  await tab.click('details.more summary');
  await fill(tab, 'Endereço do serviço', 'Rua Inventada, 10');
  await fill(tab, 'Serviço em poucas palavras', 'Troca de tomadas da cozinha');
  await item(tab, 'service', 'Instalação de tomada', '4', 'ponto', '85');
  await click(tab, 'Incluir');
  await item(tab, 'material', 'Tomada 20A com espelho', '4', 'un', '24,90');
  await shot(tab, 'quote-form', { fullPage: true });
  // Leaves in the middle and comes back: what was typed must still be there.
  await openApp(tab);
  await openApp(tab, 'editar/novo');
  await has(tab, 'the draft is still there after leaving', 'Continuando de onde você parou');
  await has(tab, 'the included item is still there', 'Instalação de tomada');
  await item(tab, 'material', 'Tomada 20A com espelho', '4', 'un', '24,90');
  await fill(tab, 'Desconto', '9,60');
  await fill(tab, 'Sinal em', 'percent');
  await fill(tab, 'Sinal', '30');
  await fill(tab, 'Início', '2027-01-11');
  await fill(tab, 'Término', '2027-01-12');
  await shot(tab, 'quote-form-bottom');
  await click(tab, 'Guardar orçamento');
  // 4 x 85.00 + 4 x 24.90 = 439.60; minus 9.60 = 430.00; 30% = 129.00
  const text = await content(tab);
  check('the total is right', /Total\s+R\$ 430,00/.test(text), text);
  check('the deposit is right', /Sinal\s+R\$ 129,00/.test(text), text);
  check('typed HTML appears as text', text.includes(ATTACK), text);
  check('the quote fits in the screen', await fits(tab));
  await shot(tab, 'quote', { fullPage: true });
}

async function sendAndReceive(tab, shot) {
  const pdf = await fileOf(tab, 'Baixar PDF');
  savePdf('orcamento.pdf', pdf);
  check('the quote PDF has the total and the Pix', /R\$ 430,00/.test(pdf) && /Pix do sinal: R\$ 129,00/.test(pdf));
  check('the logo went into the PDF', pdf.includes('/DCTDecode'));
  const href = await tab.$$eval('a', links => links.find(a => a.textContent === 'Enviar texto no WhatsApp').href);
  check('the WhatsApp link has the phone and the text', /wa\.me\/5581900000001\?text=.*430%2C00/.test(href), href);
  await click(tab, 'Aprovado');
  await click(tab, 'Recibo do sinal');
  await has(tab, 'the receipt starts filled', 'Novo recibo');
  await click(tab, 'Guardar recibo');
  await has(tab, 'the receipt has the amount in words', 'cento e vinte e nove reais');
  await shot(tab, 'receipt');
  const receipt = await fileOf(tab, 'Baixar PDF');
  savePdf('recibo.pdf', receipt);
  check('the receipt PDF has the amount in words', /cento e vinte e nove reais/.test(receipt));
  await click(tab, 'Abrir o orçamento');
  await has(tab, 'the quote knows what is missing', 'Falta receber: R$ 301,00');
  await has(tab, 'the Pix now charges the balance', 'Pix do restante: R$ 301,00');
}

async function rest(tab, shot) {
  await openApp(tab, 'resumo');
  const text = await content(tab);
  check(
    'the month shows approved and received',
    text.includes('100% dos enviados') && text.includes('R$ 129,00'),
    text
  );
  await shot(tab, 'summary');
  await openApp(tab);
  await click(tab, 'Novo orçamento');
  await click(tab, 'Recibos');
  await openApp(tab, 'cadastros');
  await has(tab, 'client and items were remembered', 'Tomada 20A com espelho');
  await shot(tab, 'records');
  for (const route of ['', 'editar/novo', 'recibos', 'novo-recibo', 'negocio', 'ajustes', 'item/novo']) {
    await tab.setViewport({ width: 320, height: 640, deviceScaleFactor: 2 });
    await openApp(tab, route);
    check(`#/${route} fits in 320 px`, await fits(tab));
  }
  await shot(tab, 'narrow');
}

/** Screens with the fictitious example, in both color schemes, for the documentation and the store. */
async function pictures(browser, shot) {
  const log = { external: [], errors: [] };
  const context = await browser.createBrowserContext();
  const tab = await openTab(context, log);
  await tab.setViewport({ width: 400, height: 800, deviceScaleFactor: 2.7 }); // 1080 x 2160, as the store asks
  await openApp(tab);
  await click(tab, 'Ver com um exemplo');
  await has(tab, 'the example appears', 'Cliente Exemplo');
  const routes = [
    ['quotes', ''],
    ['quote', 'orcamento/exemplo-orcamento'],
    ['form', 'editar/exemplo-orcamento'],
    ['business', 'negocio'],
    ['summary', 'resumo'],
  ];
  for (const scheme of ['light', 'dark']) {
    await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    for (const [name, route] of routes) {
      await openApp(tab, route);
      await shot(tab, `${scheme}-${name}`);
    }
    await tab.goto(`${ORIGIN}${BASE}/`, { waitUntil: 'load' });
    await shot(tab, `${scheme}-site`, { fullPage: true });
  }
  await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await openApp(tab, 'orcamento/exemplo-orcamento');
  await tab.evaluate(() =>
    [...document.querySelectorAll('h2')].find(e => /Mandar/.test(e.textContent)).scrollIntoView()
  );
  await shot(tab, 'light-send');
  await tab.setViewport({ width: 1280, height: 800 });
  for (const [name, path] of [
    ['desktop-site', '/'],
    ['desktop-guide', '/guias/recibo-ou-nota-fiscal/'],
    ['desktop-app', '/app/#/orcamento/exemplo-orcamento'],
  ]) {
    await tab.goto(ORIGIN + BASE + path, { waitUntil: 'load' });
    await shot(tab, name);
  }
  check('no error with the example', log.errors.length + log.external.length === 0, log.errors.join(' | '));
  await context.close();
}

/** `shot(tab, name)` saves a screenshot when SHOTS=folder is set. */
export async function productChecks(browser, { shot: takeShot }) {
  const shot = async (tab, ...rest) => {
    await tab.evaluate(() => document.querySelector('.toast-area')?.remove());
    await takeShot(tab, ...rest);
  };
  const log = { external: [], errors: [] };
  const tab = await openTab(browser, log);
  await watchFiles(tab);
  await business(tab, shot);
  await quote(tab, shot);
  await sendAndReceive(tab, shot);
  await rest(tab, shot);
  check('no error or external request', log.errors.length + log.external.length === 0, log.errors.join(' | '));
  await tab.close();
  await pictures(browser, shot);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { click, fill, openDom, until, wait } from './_dom.js';
import { startApp } from '../src/ui/kit/app.js';
import { product } from '../src/ui/product.js';
import { readLogo } from '../src/ui/screens/business.js';
import { addDays, brDate, localIso } from '../src/core/dates.js';
import { quote, receipt } from './_quotes.js';

const ATTACK = '<img src=x onerror=alert(1)>';
const TODAY = localIso();
const text = () => document.querySelector('main').textContent;
const toasts = () => document.querySelector('.toast-area')?.textContent ?? '';
const dialogButton = label => click(label, document.querySelector('dialog'));

let drawn = '';
/** Waits for what the last click started: dialogs, sharing and the change of screen (hashchange is asynchronous). */
async function settled() {
  await wait(5);
  await until(() => drawn === location.hash);
}

// Messages (5 s) and released downloads (60 s) keep timers that would hold the process long after the last test.
const { setTimeout: nodeTimeout } = globalThis;
globalThis.setTimeout = (run, ms) => (ms >= 5000 ? nodeTimeout(run, ms).unref() : nodeTimeout(run, ms));

/** Starts the app with `state` stored. `go` opens a route, `state` reads what is stored now. */
async function start(t, state = {}, { salesOn = false, storage } = {}) {
  const page = openDom();
  const config = { name: 'Sai', slug: 'sai', salesOn, price: '24,90', platform: 'web', siteUrl: '' };
  if (!storage) window.localStorage.setItem('sai:data', JSON.stringify(state));
  const context = await startApp(product, { root: document.getElementById('app'), config, storage });
  drawn = location.hash;
  page.window.addEventListener('hashchange', () => (drawn = location.hash));
  t.after(() => page.close());
  const go = async route => {
    context.go(route);
    await settled();
  };
  return { context, go, state: () => context.store.get(), window: page.window };
}
/** Files handed to the person, in order. */
function catchFiles(window) {
  const files = [];
  window.URL.createObjectURL = blob => files.push(blob) && 'blob:x';
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = new Proxy(window.HTMLAnchorElement.prototype.click, {
    apply: (original, link, args) => (link.download ? files.push(link.download) : original.apply(link, args)),
  });
  globalThis.URL.createObjectURL = window.URL.createObjectURL;
  return files;
}
const addItem = (description, quantity, price, kind = 'service') => {
  fill('Tipo', kind);
  fill('Descrição', description);
  fill('Quantidade', quantity);
  fill('Preço por unidade', price);
  click('Incluir');
};

test('from the empty screen to a saved quote, with client and items remembered', async t => {
  const app = await start(t);
  assert.match(text(), /preencha os dados do seu negócio/);
  await app.go('editar/novo');
  click('Guardar orçamento');
  assert.match(text(), /Informe o nome do cliente/);
  assert.match(text(), /Inclua pelo menos um serviço ou material/);
  assert.equal(document.activeElement.name, 'clientName'); // the first mistake of the screen
  fill('Nome do cliente', ATTACK);
  addItem('Tomada', '2,5', '24,90');
  fill('Tipo', 'material');
  fill('Descrição', 'Fio');
  fill('Quantidade', '10');
  fill('Preço por unidade', '3');
  // Not included by hand: saving includes it.
  fill('Sinal', '50');
  click('Guardar orçamento');
  await settled();
  // 2.5 x 24.90 = 62.25; + 30.00 = 92.25; half = 46.125 -> 46.13
  assert.match(text(), /TotalR\$ 92,25SinalR\$ 46,13RestanteR\$ 46,12/);
  assert.ok(text().includes(ATTACK));
  assert.equal(document.querySelector('main img'), null);
  const state = app.state();
  assert.deepEqual([state.quotes[0].number, state.quotes[0].status, state.draft], [1, 'draft', null]);
  assert.deepEqual([state.clients[0].name, state.catalog.map(i => i.description)], [ATTACK, ['Tomada', 'Fio']]);
});

test('each wrong item field has its message and nothing is included', async t => {
  const app = await start(t);
  await app.go('editar/novo');
  click('Incluir');
  assert.match(text(), /Descreva o serviço ou material/);
  for (const [quantity, price, message] of [
    ['0', '1', /Informe a quantidade/],
    ['x', '1', /Informe a quantidade/],
    ['10001', '1', /A quantidade vai até 10\.000/],
    ['1', '', /Informe o preço/],
    ['1', '-1', /Informe o preço/],
    ['1', '1000000,01', /O preço vai até R\$ 1\.000\.000,00/],
  ]) {
    addItem('A', quantity, price);
    assert.match(text(), message);
  }
  fill('Nome do cliente', 'Ana');
  click('Guardar orçamento'); // stops at the item being typed
  assert.equal(app.state().quotes.length, 0);
  assert.match(text(), /Nenhum item ainda/);
});

test('items are changed, cancelled and removed', async t => {
  const app = await start(t, { quotes: [quote()] });
  await app.go('editar/a');
  const button = label => document.querySelector(`[aria-label="${label}"]`);
  button('Alterar Visita').click();
  fill('Preço por unidade', '60');
  click('Guardar item');
  button('Alterar Visita').click();
  click('Cancelar');
  button('Tirar Tomada nova').click();
  click('Guardar orçamento');
  await settled();
  const [saved] = app.state().quotes;
  assert.deepEqual(
    saved.items.map(i => [i.description, i.price]),
    [
      ['Visita', 60],
      ['Tomada 20A', 24.9],
    ]
  );
  assert.equal(saved.number, 12);
});

test('a quote has a limit of items', async t => {
  const app = await start(t, { quotes: [quote({ items: Array(100).fill(quote().items[0]) })] });
  await app.go('editar/a');
  addItem('Mais um', '1', '1');
  assert.match(text(), /Cada orçamento tem até 100 itens/);
});

test('one tap fills the client and the item, and the unit of the deposit changes the field', async t => {
  const app = await start(t, {
    clients: [{ id: 'c', name: 'Ana', phone: '1', address: 'Rua A' }],
    catalog: [{ id: 's', kind: 'material', description: 'Fio', unit: 'rolo', price: 99 }],
  });
  await app.go('editar/novo');
  click('Ana');
  click('Fio · R$ 99,00');
  click('Incluir');
  fill('Sinal em', 'amount');
  assert.equal(document.activeElement.name, 'depositKind');
  assert.equal(document.querySelector('[name=depositValue]').value, '0,00');
  fill('Sinal', '9');
  assert.match(document.querySelector('.running-total').textContent, /R\$ 99,00Sinal R\$ 9,00/);
  click('Guardar orçamento');
  await settled();
  const [saved] = app.state().quotes;
  assert.deepEqual([saved.client.address, saved.items[0].unit, saved.deposit.value], ['Rua A', 'rolo', 9]);
  assert.equal(app.state().clients.length, 1);
});

test('wrong numbers in the conditions are refused', async t => {
  const app = await start(t, { quotes: [quote()] });
  await app.go('editar/a');
  for (const [label, value, message] of [
    ['Desconto', 'abc', /Informe um número\. Exemplo: 50,00/],
    ['Desconto', '-1', /Informe um número\. Exemplo: 50,00/],
    ['Sinal', '-1', /Informe um número\. Exemplo: 30/],
    ['Validade do orçamento, em dias', '0', /Informe de 1 a 365 dias/],
    ['Validade do orçamento, em dias', '366', /Informe de 1 a 365 dias/],
    ['Validade do orçamento, em dias', '1,5', /Informe de 1 a 365 dias/],
  ]) {
    const before = document.querySelector(`#${fill(label, value).id}`).value;
    click('Guardar orçamento');
    assert.equal(before, value);
    assert.match(text(), message);
    await app.go('editar/a');
    if (/Recomeçar/.test(text())) click('Recomeçar');
  }
  assert.deepEqual(app.state().quotes, [quote()]);
});

test('what was being typed survives leaving, and can be thrown away', async t => {
  const app = await start(t, { quotes: [quote({ status: 'sent', date: TODAY })] });
  await app.go('editar/novo');
  fill('Nome do cliente', 'Bia');
  await app.go('');
  await app.go('editar/novo');
  assert.match(text(), /Continuando de onde você parou/);
  assert.equal(document.querySelector('[name=clientName]').value, 'Bia');
  await app.go('editar/a'); // the draft of the new one does not leak into another quote
  assert.equal(document.querySelector('[name=clientName]').value, 'Ana');
  assert.match(text(), /já foi enviado/);
  await app.go('editar/novo');
  click('Recomeçar');
  assert.equal(document.querySelector('[name=clientName]').value, '');
});

test('the list: search, filter, validity and order', async t => {
  await start(t, {
    business: { name: 'E' },
    quotes: [
      quote({ id: '1', number: 1, date: addDays(TODAY, -9), status: 'sent' }),
      quote({ id: '2', number: 2, date: addDays(TODAY, -20), status: 'sent', client: { name: 'Bia' } }),
      quote({ id: '3', number: 3, date: TODAY, client: { name: '' } }),
      quote({ id: '4', number: 4, date: TODAY, status: 'approved', client: { name: 'João' } }),
    ],
  });
  assert.doesNotMatch(text(), /preencha os dados/);
  assert.match(text(), /1 vencendo em até 2 dias e 1 vencido sem resposta/);
  assert.ok(text().includes(`Vence em ${brDate(addDays(TODAY, 1))}`));
  assert.ok(text().includes(`Venceu em ${brDate(addDays(TODAY, -10))}`));
  const names = () =>
    [...document.querySelectorAll('.row strong:first-child')].map(e => e.textContent).filter(n => !/R\$/.test(n));
  assert.deepEqual(names(), ['João', 'Sem cliente', 'Ana', 'Bia']);
  click('Enviado');
  assert.deepEqual(names(), ['Ana', 'Bia']);
  fill('Buscar cliente, serviço ou número', 'joao');
  assert.match(text(), /Nenhum orçamento com esse filtro/);
  click('Todos');
  assert.deepEqual(names(), ['João']);
});

test('several expired quotes are counted in the plural', async t => {
  const old = id => quote({ id, date: '2026-01-01', status: 'sent' });
  await start(t, { quotes: [old('1'), old('2')] });
  assert.match(text(), /Orçamentos enviados: 2 vencidos sem resposta/);
});

test('the free version stops new quotes, never the existing ones', async t => {
  const quotes = Array.from({ length: 10 }, (_, i) => quote({ id: `q${i}`, number: i + 1 }));
  const app = await start(t, { quotes }, { salesOn: true });
  assert.match(text(), /guarda até 10 orçamentos/);
  await app.go('editar/novo');
  assert.match(text(), /guarda até 10 orçamentos/);
  assert.equal(document.querySelector('[name=clientName]'), null);
  await app.go('orcamento/q1');
  assert.ok(![...document.querySelectorAll('button')].some(b => b.textContent === 'Duplicar'));
  await app.go('editar/q1');
  assert.ok(document.querySelector('[name=clientName]'));
});

test('with nine quotes the tenth still enters', async t => {
  const quotes = Array.from({ length: 9 }, (_, i) => quote({ id: `q${i}`, number: i + 1 }));
  const app = await start(t, { quotes }, { salesOn: true });
  await app.go('editar/novo');
  assert.ok(document.querySelector('[name=clientName]'));
});

test('sending marks as sent and dates the draft; cancelling does not', async t => {
  const app = await start(t, { quotes: [quote({ date: '2026-01-01' })] });
  await app.go('orcamento/a');
  let answer = async () => {
    throw Object.assign(new Error(), { name: 'AbortError' });
  };
  const shared = [];
  window.navigator.canShare = () => true;
  window.navigator.share = data => shared.push(data) && answer();
  click('Enviar PDF');
  await until(() => shared.length === 1);
  await settled();
  assert.equal(app.state().quotes[0].status, 'draft');
  answer = async () => {};
  click('Enviar PDF');
  await until(() => app.state().quotes[0].status === 'sent');
  assert.equal(app.state().quotes[0].date, TODAY);
  assert.equal(shared[1].files[0].name, 'orcamento-0012-ana.pdf');
  click('Enviar PDF'); // sending again changes nothing
  await until(() => shared.length === 3);
  await settled();
  assert.equal(app.state().quotes[0].status, 'sent');
});

test('without a share sheet the PDF is downloaded and the quote stays a draft', async t => {
  const app = await start(t, { quotes: [quote()] });
  const files = catchFiles(app.window);
  await app.go('orcamento/a');
  click('Enviar PDF');
  await until(() => /Anexe na conversa/.test(toasts()));
  click('Baixar PDF');
  await until(() => /PDF baixado\.$/.test(toasts()));
  assert.equal(files.filter(f => f === 'orcamento-0012-ana.pdf').length, 2);
  assert.equal(app.state().quotes[0].status, 'draft');
});

test('the WhatsApp text goes to the client and marks the draft as sent', async t => {
  const app = await start(t, { business: { name: 'E', pixKey: 'a@example.com' }, quotes: [quote()] });
  await app.go('orcamento/a');
  const link = [...document.querySelectorAll('a')].find(a => a.textContent === 'Enviar texto no WhatsApp');
  assert.ok(link.href.startsWith('https://wa.me/5581900000000?text='));
  assert.match(decodeURIComponent(link.href), /Pix do total \(R\$ 349,60\)/);
  link.addEventListener('click', event => event.preventDefault());
  link.click();
  await until(() => app.state().quotes[0].status === 'sent');
  assert.match(text(), /Pix do total: R\$ 349,60/);
});

test('status, renewal, copy and removal', async t => {
  const sent = quote({ status: 'sent', date: addDays(TODAY, -30) });
  const app = await start(t, { quotes: [sent], receipts: [receipt({ quoteId: 'a' })] });
  await app.go('orcamento/a');
  assert.match(text(), /Venceu em/);
  click('Renovar por 10 dias');
  assert.equal(app.state().quotes[0].date, TODAY);
  assert.doesNotMatch(text(), /Renovar/);
  click('Aprovado');
  assert.equal(app.state().quotes[0].status, 'approved');
  click('Duplicar');
  await settled();
  const copy = app.state().quotes[1];
  assert.deepEqual([copy.number, copy.status], [13, 'draft']);
  assert.match(text(), /Editar nº 0013/);
  fill('Nome do cliente', 'Bia'); // leaves a draft of the copy
  await app.go(`orcamento/${copy.id}`);
  click('Apagar');
  dialogButton('Cancelar');
  await settled();
  assert.equal(app.state().quotes.length, 2);
  click('Apagar');
  dialogButton('Apagar');
  await settled();
  assert.deepEqual([app.state().quotes.length, app.state().draft], [1, null]);
  await app.go('orcamento/a');
  click('Apagar');
  dialogButton('Apagar');
  await settled();
  assert.deepEqual([app.state().quotes.length, app.state().receipts.length], [0, 1]);
});

test('shows what is missing for art. 40, and hides it when complete', async t => {
  const full = quote({ id: 'b', payment: 'Pix', startDate: TODAY, endDate: TODAY, notes: 'Obs', title: '' });
  const app = await start(t, { quotes: [quote(), full] });
  await app.go('orcamento/a');
  assert.match(text(), /art\. 40 .* condições de pagamento, data de início, data de término\./);
  await app.go('orcamento/b');
  assert.doesNotMatch(text(), /art\. 40/);
});

test('deposit receipt, balance receipt and the quote settled', async t => {
  const app = await start(t, { quotes: [quote({ deposit: { kind: 'amount', value: 100 }, status: 'approved' })] });
  const files = catchFiles(app.window);
  await app.go('orcamento/a');
  click('Recibo do sinal');
  await settled();
  fill('Valor recebido', '400');
  click('Guardar recibo');
  assert.match(text(), /faltam só R\$ 349,60/);
  fill('Valor recebido', '100');
  click('Guardar recibo');
  await settled();
  assert.match(text(), /Recebi de Ana a quantia de R\$ 100,00 \(cem reais\)/);
  assert.match(text(), /Falta seu nome e sua cidade/);
  click('Enviar PDF');
  await until(() => /Anexe na conversa/.test(toasts()));
  click('Baixar PDF');
  await until(() => files.filter(f => f === 'recibo-0001-ana.pdf').length === 2);
  click('Abrir o orçamento');
  await settled();
  assert.match(text(), /Recibo nº 0001 \(sinal\)/);
  click('Recibo do restante');
  await settled();
  click('Guardar recibo');
  await settled();
  assert.match(text(), /está quitado/);
  await app.go('orcamento/a');
  assert.match(text(), /Falta receber: R\$ 0,00/);
  assert.doesNotMatch(text(), /Recibo do/);
  assert.deepEqual(
    app.state().receipts.map(r => [r.number, r.kind]),
    [
      [1, 'deposit'],
      [2, 'rest'],
    ]
  );
});

test('a single receipt, shared and removed', async t => {
  const app = await start(t, { business: { name: 'E', city: 'Recife' } });
  await app.go('recibos');
  click('Fazer recibo avulso');
  await settled();
  click('Guardar recibo');
  assert.match(text(), /Informe quem pagou/);
  fill('Quem pagou', ATTACK);
  fill('Valor recebido', '24,90');
  fill('Referente a', 'visita');
  click('Guardar recibo');
  await settled();
  assert.match(text(), /vinte e quatro reais e noventa centavos/);
  assert.equal(document.querySelector('main img'), null);
  const shared = [];
  window.navigator.canShare = () => true;
  window.navigator.share = async data => shared.push(data);
  click('Enviar PDF');
  await until(() => shared.length);
  assert.doesNotMatch(toasts(), /Anexe/);
  await app.go('recibos');
  assert.match(text(), /Avulso/);
  document.querySelector('.row').click();
  await settled();
  click('Apagar');
  dialogButton('Cancelar');
  await settled();
  assert.equal(app.state().receipts.length, 1);
  click('Apagar');
  dialogButton('Apagar');
  await settled();
  assert.match(text(), /Recibo com o valor por extenso/);
});

test('receipts are listed from the newest', async t => {
  const receipts = [
    receipt({ number: 1 }),
    receipt({ id: 'r2', number: 2 }),
    receipt({ id: 'r3', number: 3, date: '2026-01-01' }),
  ];
  const app = await start(t, { receipts });
  await app.go('recibos');
  const numbers = [...document.querySelectorAll('.row-note')].map(e => e.textContent.slice(3, 7));
  assert.deepEqual(numbers, ['0002', '0001', '0003']);
});

test('addresses of records that no longer exist explain it', async t => {
  const app = await start(t);
  for (const route of ['orcamento/x', 'editar/x', 'recibo/x', 'novo-recibo/x', 'cliente/x', 'item/x']) {
    await app.go(route);
    assert.match(text(), /não encontrado/, route);
  }
});

test('clients and catalog: include, change and remove', async t => {
  const app = await start(t, { business: { name: 'E' } });
  await app.go('cadastros');
  assert.match(text(), /aparece aqui sozinho/);
  await app.go('cliente/novo');
  click('Guardar');
  assert.match(text(), /Informe o nome/);
  fill('Nome', 'Ana');
  click('Guardar');
  await settled();
  await app.go('item/novo');
  click('Guardar');
  assert.match(text(), /Descreva o serviço[\s\S]*Informe o preço/);
  fill('Descrição', 'Visita');
  fill('Preço por unidade', '50,005');
  click('Guardar');
  await settled();
  assert.match(text(), /VisitaServiçoR\$ 50,01 \/ un/);
  await app.go(`item/${app.state().catalog[0].id}`);
  assert.equal(document.querySelector('h1').textContent, 'Visita');
  fill('Tipo', 'material');
  click('Guardar');
  await settled();
  assert.deepEqual([app.state().catalog.length, app.state().catalog[0].kind], [1, 'material']);
  await app.go(`cliente/${app.state().clients[0].id}`);
  fill('WhatsApp, com DDD', '(81) 90000-0000');
  click('Guardar');
  await settled();
  assert.equal(app.state().clients[0].phone, '(81) 90000-0000');
  await app.go(`cliente/${app.state().clients[0].id}`);
  click('Apagar');
  dialogButton('Cancelar');
  await settled();
  click('Apagar');
  dialogButton('Apagar');
  await settled();
  assert.deepEqual([app.state().clients.length, app.state().catalog.length], [0, 1]);
});

test('business: required name, Pix key, color and default conditions', async t => {
  const app = await start(t);
  await app.go('negocio');
  fill('Validade padrão, em dias', '0');
  fill('Chave Pix (opcional)', '81900000000');
  click('Guardar');
  assert.match(text(), /Informe seu nome[\s\S]*escreva com \+55[\s\S]*Informe de 1 a 365 dias/);
  fill('Seu nome ou nome do negócio', ATTACK);
  assert.ok(document.querySelector('.letterhead').textContent.includes(ATTACK));
  fill('Chave Pix (opcional)', '');
  fill('Validade padrão, em dias', '15');
  fill('Formas de pagamento que você aceita', 'Pix');
  document.querySelector('[aria-label=Verde]').click();
  assert.equal(document.activeElement.getAttribute('aria-pressed'), 'true');
  click('Guardar');
  await settled();
  const { business } = app.state();
  assert.deepEqual([business.name, business.color, business.validityDays], [ATTACK, 'green', 15]);
  await app.go('cadastros');
  assert.ok(text().includes(ATTACK));
  await app.go('editar/novo');
  assert.equal(document.querySelector('[name=validityDays]').value, '15');
  assert.equal(document.querySelector('[name=payment]').value, 'Pix');
});

test('the logo is chosen, refused when it is not an image, and removed', async t => {
  const app = await start(t, { business: { name: 'E' } });
  await app.go('negocio');
  const choose = files => {
    const input = document.getElementById('logo-file');
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  choose([]);
  choose([{}]); // jsdom has no createImageBitmap: the same as a file that is not an image
  await until(() => /Não foi possível usar esta imagem/.test(toasts()));
  globalThis.createImageBitmap = async () => ({ width: 10, height: 10, close() {} });
  t.after(() => delete globalThis.createImageBitmap);
  window.HTMLCanvasElement.prototype.getContext = () => ({ fillRect() {}, drawImage() {} });
  window.HTMLCanvasElement.prototype.toBlob = done => done(new window.Blob([Uint8Array.from([0xff, 0xd8, 0xff, 1])]));
  choose([{}]);
  await until(() => document.querySelector('.letterhead img'));
  assert.equal(document.querySelector('.letterhead img').getAttribute('src'), 'data:image/jpeg;base64,/9j/AQ==');
  click('Guardar');
  await settled();
  assert.equal(app.state().business.logo, '/9j/AQ==');
  await app.go('negocio');
  click('Tirar logo');
  click('Guardar');
  await settled();
  assert.equal(app.state().business.logo, '');
});

test('a large logo is reduced until it fits', async t => {
  await start(t);
  const sides = [];
  const convert = limit => async (_, side) => {
    sides.push(side);
    return new window.Blob(['x'.repeat(side > limit ? 70_000 : 300)]);
  };
  assert.equal((await readLogo({}, convert(300))).length, 400); // 300 bytes in base64
  assert.deepEqual(sides, [400, 280]);
  assert.equal(await readLogo({}, convert(0)), '');
  const original = window.FileReader.prototype.readAsDataURL;
  window.FileReader.prototype.readAsDataURL = function () {
    this.onerror();
  };
  assert.equal(await readLogo({}, convert(300)), '');
  window.FileReader.prototype.readAsDataURL = original;
});

test('summary: the month, the neighbors and who still has to pay', async t => {
  const quotes = [quote({ date: TODAY, status: 'approved' })];
  const app = await start(t, { quotes, receipts: [receipt({ quoteId: 'a', date: TODAY })] });
  await app.go('resumo');
  assert.match(text(), /100% dos enviados/);
  assert.match(text(), /A receberR\$ 249,60/); // 349.60 - 100.00
  assert.equal(document.querySelector('[aria-label="Próximo mês"]'), null);
  document.querySelector('[aria-label="Mês anterior"]').click();
  await settled();
  assert.match(text(), /Enviados0/);
  assert.ok(document.querySelector('[aria-label="Próximo mês"]'));
  await app.go('resumo/2027-99');
  assert.match(text(), /100% dos enviados/);
});

test('the example comes and goes', async t => {
  const app = await start(t);
  click('Ver com um exemplo');
  assert.match(text(), /Cliente Exemplo/);
  await app.go('resumo');
  assert.match(text(), /Nada em aberto/);
  await app.go('');
  click('Apagar exemplo');
  dialogButton('Cancelar');
  await settled();
  assert.equal(app.state().quotes.length, 1);
  click('Apagar exemplo');
  dialogButton('Apagar exemplo');
  await settled();
  assert.match(text(), /Seu primeiro orçamento/);
});

test('when the device refuses to save, the person is told and nothing is lost on the screen', async t => {
  const full = {
    getItem: key =>
      key === 'sai:data' ? JSON.stringify({ quotes: [quote()], clients: [{ id: 'c', name: 'Z' }] }) : null,
    setItem() {
      throw new Error('full');
    },
    removeItem() {},
  };
  const app = await start(t, {}, { storage: full });
  for (const [route, act] of [
    ['orcamento/a', () => click('Aprovado')],
    ['orcamento/a', () => click('Duplicar')],
    ['orcamento/a', () => (click('Apagar'), dialogButton('Apagar'))],
    ['editar/a', () => click('Guardar orçamento')],
    ['cliente/c', () => click('Guardar')],
    ['negocio', () => (fill('Seu nome ou nome do negócio', 'E'), click('Guardar'))],
  ]) {
    await app.go(route);
    document.querySelector('.toast-area')?.remove();
    const before = location.hash;
    act();
    await settled();
    assert.match(toasts(), /não deixou salvar/, route);
    assert.equal(location.hash, before);
  }
  await app.go('novo-recibo/a');
  click('Guardar recibo');
  assert.equal(location.hash, '#/novo-recibo/a');
});

// Shared tools: money, dates, text, Pix, license and backup. Expected values were worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { brl, decimal, parseNumber, plain, round, splitAmount } from '../../src/core/money.js';
import * as dates from '../../src/core/dates.js';
import { cleanNumber, cleanText, esc, fileName, newId, plural, searchable } from '../../src/core/text.js';
import { crc16, isPixKey, normalizePixKey, pixCode } from '../../src/core/pix.js';
import { createPlan, readLicense, signLicense } from '../../src/core/license.js';
import { MAX_BACKUP_BYTES, makeBackup, readBackup } from '../../src/core/backup.js';

test('money is shown in the Brazilian format and rounded to cents', () => {
  assert.equal(brl(1234567.891), 'R$ 1.234.567,89');
  assert.equal(brl(-0.5), '-R$ 0,50');
  assert.equal(brl(-0.001), 'R$ 0,00');
  assert.equal(round(1.005), 1.01);
  assert.equal(round(-1.005), -1.01);
  assert.equal(decimal(1000, 0), '1.000');
  assert.deepEqual(
    [plain(1.5), plain(2), plain(0.125), plain(1000), plain(100, 0)],
    ['1,5', '2', '0,125', '1.000', '100']
  );
});

test('typed numbers are read as a Brazilian writes them', () => {
  const cases = {
    '1.234,56': 1234.56,
    1234.56: 1234.56,
    'R$ 10': 10,
    '1.500': 1500,
    1.5: 1.5,
    '-2,5': -2.5,
    ',5': 0.5,
  };
  for (const [text, value] of Object.entries(cases)) assert.equal(parseNumber(text), value, text);
  for (const text of ['', null, undefined, 'abc', '1e5', '-', ',', '1,2,3', '<b>1</b>'])
    assert.equal(parseNumber(text), null, String(text));
});

test('a split amount always adds up to the total', () => {
  assert.deepEqual(splitAmount(100, [1, 1, 1]), [33.34, 33.33, 33.33]);
  assert.deepEqual(splitAmount(10, [3, 1]), [7.5, 2.5]);
  assert.deepEqual(splitAmount(0.05, [0, 0]), [0.03, 0.02]);
  assert.deepEqual(splitAmount(10, []), []);
  const parts = splitAmount(1234.57, [1.3, 2.7, 9.1, 0, 4.4]);
  assert.equal(Math.round(parts.reduce((a, b) => a + b, 0) * 100), 123457);
  assert.equal(parts[3], 0);
});

test('dates do not move with months, leap years or time zones', () => {
  assert.equal(dates.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(dates.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dates.addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(dates.addMonths('2027-01-15', -1), '2026-12-15');
  assert.equal(dates.addMonths('2026-12-05', 13), '2028-01-05');
  assert.equal(dates.diffDays('2027-01-01', '2027-12-31'), 364);
  assert.equal(dates.weekday('2027-01-01'), 5); // a Friday
  assert.equal(dates.daysInMonth(2028, 2), 29);
  assert.equal(dates.localIso(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
  assert.match(dates.localIso(), /^\d{4}-\d{2}-\d{2}$/);
});

test('only days that exist are dates', () => {
  assert.ok(dates.isIsoDate('2028-02-29'));
  for (const text of ['2027-02-29', '2027-13-01', '2027-1-1', '', null, 20270101, '2027-00-10'])
    assert.equal(dates.isIsoDate(text), false);
  assert.equal(dates.brDate('2027-01-05'), '05/01/2027');
  assert.equal(dates.brDate('x'), '');
  assert.equal(dates.longDate('2027-03-05'), '5 de março de 2027');
  assert.equal(dates.longDate('2027-01-01'), '1º de janeiro de 2027');
  assert.equal(dates.monthName('2027-12'), 'dezembro de 2027');
});

test('text from outside is cleaned and limited', () => {
  assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(esc(null), '');
  assert.equal(cleanText('  a\u0000b\nc  '), 'a b c');
  assert.equal(cleanText('a\r\nb\u0007', 50, { multiline: true }), 'a\nb');
  assert.equal(cleanText('abcdef', 3), 'abc');
  assert.equal(cleanText(12), '12');
  assert.equal(cleanText({}), '');
  assert.equal(cleanNumber(5, { max: 4, fallback: 1 }), 1);
  assert.equal(cleanNumber('5'), 0);
  assert.equal(cleanNumber(NaN), 0);
  assert.equal(cleanNumber(5), 5);
  assert.equal(searchable('São João'), 'sao joao');
  assert.equal(searchable(null), '');
  assert.equal(fileName('Orçamento nº 5 / Zé'), 'orcamento-no-5-ze');
  assert.equal(fileName('***'), 'arquivo');
  assert.equal(plural(1, 'item', 'itens'), '1 item');
  assert.equal(plural(0, 'item', 'itens'), '0 itens');
  assert.equal(new Set(Array.from({ length: 500 }, () => newId())).size, 500);
});

test('the Pix code follows the standard', () => {
  assert.equal(crc16('123456789'), '29B1'); // reference value of CRC-16/CCITT-FALSE
  // Example of the Banco Central manual (static code, random key, no amount).
  const manual = pixCode({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' });
  assert.equal(
    manual,
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304' +
      manual.slice(-4)
  );
  assert.equal(crc16(manual.slice(0, -4)), manual.slice(-4));
  const paid = pixCode({
    key: 'A@b.com',
    name: 'José São',
    city: 'São Paulo',
    amount: 19.9,
    message: 'Peça nº 1',
    id: 'AB-1',
  });
  assert.match(paid, /0107a@b\.com0209PECA NO 1/);
  assert.match(paid, /540519\.90/);
  assert.match(paid, /5908JOSE SAO6009SAO PAULO62070503AB1/);
  assert.match(pixCode({ key: 'a@b.com', name: '!!!', city: '', id: '--' }), /5909RECEBEDOR6006BRASIL62070503\*\*\*/);
});

test('Pix keys are normalized and checked by format', () => {
  assert.equal(normalizePixKey(' 123.456.789-09 '), '12345678909');
  assert.equal(normalizePixKey('(11) 98765-4321'), '+5511987654321');
  assert.equal(normalizePixKey('+55 11 98765-4321'), '+5511987654321');
  assert.equal(normalizePixKey('123E4567-E12B-12D1-A456-426655440000'), '123e4567-e12b-12d1-a456-426655440000');
  for (const key of ['a@b.com', '12.345.678/0001-95', '12ABC34501DE35', '123.456.789-09', '(11) 98765-4321'])
    assert.ok(isPixKey(key), key);
  // 11987654321 is a mobile number without +55: accepting it as a CPF would send the money to someone else.
  for (const key of ['', null, 'abc', '123', '11987654321', '111.111.111-11', '123.456.789-00', '+1 202 555 0100'])
    assert.equal(isPixKey(key), false, String(key));
});

async function keyPair() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return Promise.all([crypto.subtle.exportKey('jwk', pair.privateKey), crypto.subtle.exportKey('jwk', pair.publicKey)]);
}

test('a license only works when signed by the owner, for this app', async () => {
  const [privateJwk, publicJwk] = await keyPair();
  const [, otherPublic] = await keyPair();
  const text = await signLicense({ app: 'modelo', holder: 'João & Cia', date: '2027-01-02' }, privateJwk);
  const expected = { holder: 'João & Cia', date: '2027-01-02' };
  assert.deepEqual(await readLicense(text, { app: 'modelo', publicJwk }), expected);
  assert.deepEqual(
    await readLicense(` ${text.slice(0, 20)}\n${text.slice(20)} `, { app: 'modelo', publicJwk }),
    expected
  );
  assert.equal(await readLicense(text, { app: 'outro', publicJwk }), null);
  assert.equal(await readLicense(text, { app: 'modelo', publicJwk: otherPublic }), null);
  assert.equal(await readLicense(text, { app: 'modelo', publicJwk: null }), null);
  const forged =
    btoa(JSON.stringify({ app: 'modelo', holder: 'x', date: '' })).replace(/=/g, '') + '.' + text.split('.')[1];
  for (const bad of [forged, '', null, 'a.b', 'sem ponto', 'x'.repeat(2000), `${text}.a`])
    assert.equal(await readLicense(bad, { app: 'modelo', publicJwk }), null);
});

test('limits only exist while there is something to buy', () => {
  const limits = { notes: 3 };
  const free = createPlan({ salesOn: true, license: null, limits });
  assert.deepEqual(
    [free.full, free.canAdd('notes', 2), free.canAdd('notes', 3), free.left('notes', 1), free.left('notes', 9)],
    [false, true, false, 2, 0]
  );
  for (const plan of [
    createPlan({ salesOn: false, license: null, limits }),
    createPlan({ salesOn: true, license: {}, limits }),
  ])
    assert.deepEqual([plan.full, plan.canAdd('notes', 99), plan.left('notes', 99)], [true, true, Infinity]);
});

test('a backup comes back the same and anything else is refused', () => {
  const text = makeBackup({ app: 'modelo', data: { a: [1, 'ç'] } });
  assert.deepEqual(readBackup(text, 'modelo'), { data: { a: [1, 'ç'] } });
  assert.match(readBackup(text, 'outro').error, /não é um backup deste app/);
  assert.match(readBackup('{', 'modelo').error, /não é um backup válido/);
  assert.match(readBackup('null', 'modelo').error, /não é um backup deste app/);
  assert.match(readBackup('{"app":"modelo","version":2}', 'modelo').error, /versão mais nova/);
  assert.match(readBackup('{"app":"modelo","version":1,"data":[]}', 'modelo').error, /vazio ou danificado/);
  assert.match(readBackup({ length: MAX_BACKUP_BYTES + 1 }, 'modelo').error, /grande demais/);
});

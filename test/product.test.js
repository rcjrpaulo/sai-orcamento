// SAMPLE: tests of the product. Replace with the real ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { click, fill, openDom } from './_dom.js';
import { startApp } from '../src/ui/kit/app.js';
import { LIMITS, LIMITS_TEXT, parseState } from '../src/domain/product.js';
import { homeScreen } from '../src/ui/screens/home.js';

test('a note is saved, an empty one is refused and the limit appears', async () => {
  const page = openDom();
  const config = { name: 'M', slug: 'm', salesOn: true, price: '1,00', platform: 'web' };
  await startApp(
    { parse: parseState, limits: LIMITS, limitsText: LIMITS_TEXT, nav: [], screens: { '': homeScreen } },
    { root: document.getElementById('app'), config }
  );
  click('Guardar');
  assert.match(document.body.textContent, /Escreva alguma coisa/);
  for (const note of ['a', 'b', 'c']) {
    fill('Anotação', note);
    click('Guardar');
  }
  assert.match(document.body.textContent, /A versão gratuita guarda 3 anotações/);
  assert.deepEqual(parseState({ notes: 5 }), { notes: [] });
  page.close();
});

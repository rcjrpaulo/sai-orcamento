import test from 'node:test';
import assert from 'node:assert/strict';
import { amountInWords, integerInWords } from '../src/domain/words.js';

const CASES = [
  [0, 'zero reais'],
  [0.01, 'um centavo'],
  [0.02, 'dois centavos'],
  [0.5, 'cinquenta centavos'],
  [0.99, 'noventa e nove centavos'],
  [1, 'um real'],
  [1.01, 'um real e um centavo'],
  [2, 'dois reais'],
  [10, 'dez reais'],
  [14, 'quatorze reais'],
  [16, 'dezesseis reais'],
  [19.9, 'dezenove reais e noventa centavos'],
  [20, 'vinte reais'],
  [21, 'vinte e um reais'],
  [24.9, 'vinte e quatro reais e noventa centavos'],
  [99, 'noventa e nove reais'],
  [100, 'cem reais'],
  [101, 'cento e um reais'],
  [110, 'cento e dez reais'],
  [199, 'cento e noventa e nove reais'],
  [200, 'duzentos reais'],
  [345, 'trezentos e quarenta e cinco reais'],
  [500, 'quinhentos reais'],
  [999, 'novecentos e noventa e nove reais'],
  [1000, 'mil reais'],
  [1001, 'mil e um reais'],
  [1021, 'mil e vinte e um reais'],
  [1100, 'mil e cem reais'],
  [1101, 'mil cento e um reais'],
  [1200, 'mil e duzentos reais'],
  [1234.56, 'mil duzentos e trinta e quatro reais e cinquenta e seis centavos'],
  [2000, 'dois mil reais'],
  [2001, 'dois mil e um reais'],
  [10000, 'dez mil reais'],
  [21000, 'vinte e um mil reais'],
  [100000, 'cem mil reais'],
  [101000, 'cento e um mil reais'],
  [100100, 'cem mil e cem reais'],
  [999999.99, 'novecentos e noventa e nove mil novecentos e noventa e nove reais e noventa e nove centavos'],
  [1000000, 'um milhão de reais'],
  [1000000.5, 'um milhão de reais e cinquenta centavos'],
  [1000001, 'um milhão e um reais'],
  [1001000, 'um milhão e mil reais'],
  [1100000, 'um milhão e cem mil reais'],
  [1234567.89, 'um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete reais e oitenta e nove centavos'],
  [2000000, 'dois milhões de reais'],
  [2500000, 'dois milhões e quinhentos mil reais'],
  [1000000000, 'um bilhão de reais'],
  [3000000000, 'três bilhões de reais'],
  [1002000000, 'um bilhão e dois milhões de reais'],
  [2000000000000, 'dois trilhões de reais'],
];

test('amounts in words, case by case', () => {
  for (const [amount, text] of CASES) assert.equal(amountInWords(amount), text, String(amount));
});

test('cents are rounded before being written, and never become "cem centavos"', () => {
  assert.equal(amountInWords(0.999), 'um real');
  assert.equal(amountInWords(1.005), 'um real e um centavo'); // the classic floating-point trap
  assert.equal(amountInWords(0.1 + 0.2), 'trinta centavos');
});

test('what is not an amount has no words', () => {
  for (const value of [NaN, Infinity, -1, 1e13, null, '10', undefined]) assert.equal(amountInWords(value), '');
});

test('every number up to a thousand has its own words', () => {
  const all = new Set(Array.from({ length: 1001 }, (_, i) => integerInWords(i)));
  assert.equal(all.size, 1001);
  for (const text of all) assert.doesNotMatch(text, /undefined| {2}| e$|^ /);
});

// Amounts written out in Portuguese, as receipts ask for.
import { round } from '../core/money.js';

const UNITS = [
  ...['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'],
  ...['treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'],
];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = [
  ...['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos'],
  ...['seiscentos', 'setecentos', 'oitocentos', 'novecentos'],
];
const SCALES = [null, ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões'], ['trilhão', 'trilhões']];
const MAX = 1e13; // above this the cents no longer fit exactly in a number

/** 1 to 999 */
function hundredsInWords(value) {
  if (value === 100) return 'cem';
  const parts = [];
  const rest = value % 100;
  if (value >= 100) parts.push(HUNDREDS[Math.floor(value / 100)]);
  if (rest >= 20) {
    parts.push(TENS[Math.floor(rest / 10)]);
    if (rest % 10) parts.push(UNITS[rest % 10]);
  } else if (rest) parts.push(UNITS[rest]);
  return parts.join(' e ');
}

function groupInWords(value, scale) {
  if (!scale) return hundredsInWords(value);
  const [one, many] = SCALES[scale];
  if (scale === 1 && value === 1) return one; // "mil", not "um mil"
  return `${hundredsInWords(value)} ${value === 1 ? one : many}`;
}

/** Whole number from 0 up. "e" joins the last group only when it is below 100 or a round hundred: "mil e cem". */
export function integerInWords(value) {
  if (value === 0) return UNITS[0];
  const groups = [];
  for (let rest = value, scale = 0; rest > 0; rest = Math.floor(rest / 1000), scale++)
    if (rest % 1000) groups.unshift({ value: rest % 1000, scale });
  return groups
    .map((group, i) => {
      const text = groupInWords(group.value, group.scale);
      if (i === 0) return text;
      const joined = i === groups.length - 1 && (group.value < 100 || group.value % 100 === 0);
      return (joined ? ' e ' : ' ') + text;
    })
    .join('');
}

/** 1100.5 -> "mil e cem reais e cinquenta centavos". Empty for what is not an amount. */
export function amountInWords(amount) {
  if (!Number.isFinite(amount) || amount < 0 || amount >= MAX) return '';
  const cents = Math.round(round(amount) * 100);
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  const restText = rest ? `${integerInWords(rest)} ${rest === 1 ? 'centavo' : 'centavos'}` : '';
  if (!whole && rest) return restText;
  // "dois milhões de reais", but "dois milhões e um reais".
  const of = whole >= 1_000_000 && whole % 1_000_000 === 0 ? 'de ' : '';
  return `${integerInWords(whole)} ${of}${whole === 1 ? 'real' : 'reais'}${restText && ` e ${restText}`}`;
}

// Money and numbers in the Brazilian format. Amounts are plain numbers in reais, rounded to cents.

/** Rounds to `places` decimals without the classic 1.005 floating-point surprise. */
export function round(value, places = 2) {
  const factor = 10 ** places;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * factor + 1e-7)) / factor || 0;
}

/** 1234.5 -> "1.234,50" */
export function decimal(value, places = 2) {
  const fixed = Math.abs(round(value, places)).toFixed(places);
  const [whole, cents] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const signal = round(value, places) < 0 ? '-' : '';
  return signal + grouped + (cents ? `,${cents}` : '');
}

/** 1234.5 -> "R$ 1.234,50" */
export const brl = value => (round(value) < 0 ? '-' : '') + 'R$ ' + decimal(Math.abs(value));

/** Number without useless zeros: 1.50 -> "1,5". */
export const plain = (value, places = 3) =>
  decimal(value, places)
    .replace(/(,\d*?)0+$/, '$1')
    .replace(/,$/, '');

/**
 * Reads what a person types: "1.234,56", "1234.56", "R$ 10", "10". Returns null when it is not a number.
 * A single dot followed by exactly three digits is a thousands separator, as written in Brazil.
 */
export function parseNumber(text) {
  const raw = String(text ?? '').replace(/R\$|\s/g, '');
  if (!/^-?[\d.,]+$/.test(raw) || !/\d/.test(raw)) return null;
  let normalized = raw;
  if (raw.includes(',')) normalized = raw.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) normalized = raw.replace(/\./g, '');
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

/** Splits an amount into parts that add up exactly, giving the leftover cents to the largest remainders. */
export function splitAmount(total, weights) {
  const cents = Math.round(round(total) * 100);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!weights.length) return [];
  const exact = weights.map(w => (sum > 0 ? (cents * w) / sum : cents / weights.length));
  const parts = exact.map(Math.floor);
  const missing = cents - parts.reduce((a, b) => a + b, 0);
  exact
    .map((value, index) => ({ index, rest: value - parts[index] }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, missing)
    .forEach(({ index }) => (parts[index] += 1));
  return parts.map(part => part / 100);
}

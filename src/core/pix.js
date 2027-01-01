// Static Pix "copia e cola" code (BR Code, EMV format, Banco Central do Brasil manual).
import { searchable } from './text.js';

const field = (id, value) => id + String(value.length).padStart(2, '0') + value;
const ascii = (text, max) =>
  searchable(text)
    .toUpperCase()
    .replace(/[^A-Z0-9 $%*+\-./:]/g, ' ')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

/** CRC-16/CCITT-FALSE, the check the standard requires at the end of the code. */
export function crc16(text) {
  let crc = 0xffff;
  for (const char of text) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Cleans a key the way banks expect it: digits for CPF/CNPJ, +55 for phones, lower case for e-mail and random keys. */
export function normalizePixKey(key) {
  const text = String(key ?? '').trim();
  if (text.includes('@')) return text.toLowerCase();
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text)) return text.toLowerCase();
  if (text.startsWith('+')) return '+' + text.replace(/\D/g, '');
  if (/^\(/.test(text)) return '+55' + text.replace(/\D/g, '');
  return text.replace(/[.\-/\s]/g, '').toUpperCase();
}

/** Check digits of a CPF. Without them, a mobile number typed without +55 (also 11 digits) would pass as a CPF. */
function isCpf(digits) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  const checkDigit = size => {
    const sum = [...digits.slice(0, size)].reduce((total, digit, i) => total + digit * (size + 1 - i), 0);
    return ((sum * 10) % 11) % 10;
  };
  return checkDigit(9) === Number(digits[9]) && checkDigit(10) === Number(digits[10]);
}

/** True for the formats of key the Banco Central accepts (the format, not whether the key exists). */
export function isPixKey(key) {
  const value = normalizePixKey(key);
  return (
    /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(value) ||
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value) ||
    /^\+55\d{10,11}$/.test(value) ||
    isCpf(value) ||
    /^[0-9A-Z]{12}\d{2}$/.test(value)
  );
}

/** Builds the code. Without `amount`, whoever pays types the amount. */
export function pixCode({ key, name, city, amount = 0, id = '***', message = '' }) {
  const pixKey = normalizePixKey(key);
  const room = 99 - 18 - 4 - pixKey.length - 4;
  const note = ascii(message, Math.max(0, Math.min(40, room)));
  const account = field('00', 'br.gov.bcb.pix') + field('01', pixKey) + (note ? field('02', note) : '');
  const code =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    (amount > 0 ? field('54', amount.toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', ascii(name, 25) || 'RECEBEDOR') +
    field('60', ascii(city, 15) || 'BRASIL') +
    field('62', field('05', id.replace(/[^A-Za-z0-9*]/g, '').slice(0, 25) || '***')) +
    '6304';
  return code + crc16(code);
}

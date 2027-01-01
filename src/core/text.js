// Text that comes from outside (person, file, address) goes through here before being stored or shown.

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escapes for HTML. Only the build writes HTML as text; the browser builds elements (src/ui/kit/dom.js). */
export const esc = text => String(text ?? '').replace(/[&<>"']/g, char => ENTITIES[char]);

/** Removes control characters, trims and limits the size. `multiline` keeps the line breaks. */
export function cleanText(value, max = 200, { multiline = false } = {}) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const safe = String(value)
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, char => (multiline && char === '\n' ? char : ' '));
  return safe.trim().slice(0, max).trim();
}

/** Finite number within the limits, or the fallback. */
export function cleanNumber(value, { min = 0, max = 1e9, fallback = 0 } = {}) {
  const number = typeof value === 'number' ? value : NaN;
  return Number.isFinite(number) && number >= min && number <= max ? number : fallback;
}

/** Lower case without accents, for searching and sorting. */
export const searchable = text =>
  String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** File name without accents, spaces or symbols. */
export const fileName = text =>
  searchable(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'arquivo';

/** "1 item" / "2 itens" */
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Random identifier, unique enough for records that live on one device. */
export function newId(random = globalThis.crypto) {
  return Array.from(random.getRandomValues(new Uint8Array(9)), byte => byte.toString(36).padStart(2, '0')).join('');
}

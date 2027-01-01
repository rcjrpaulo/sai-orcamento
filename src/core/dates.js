// Calendar dates as "YYYY-MM-DD" text. All the math is in UTC, so daylight saving and time zones never move a day.
const DAY = 86_400_000;
export const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const pad = n => String(n).padStart(2, '0');
const toUtc = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const fromUtc = ms => new Date(ms).toISOString().slice(0, 10);

/** True only for a day that exists ("2027-02-30" does not). */
export const isIsoDate = text =>
  typeof text === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(text) &&
  !Number.isNaN(toUtc(text)) &&
  fromUtc(toUtc(text)) === text;

/** The local day of the device (not the UTC one, which changes at 9 pm in Brasília). */
export const localIso = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const addDays = (iso, days) => fromUtc(toUtc(iso) + days * DAY);
export const diffDays = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY);
export const weekday = iso => new Date(toUtc(iso)).getUTCDay();
export const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Same day `months` later, pulled back when the month is shorter (Jan 31 + 1 = Feb 28). */
export function addMonths(iso, months) {
  const index = +iso.slice(0, 4) * 12 + (+iso.slice(5, 7) - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(Math.min(+iso.slice(8, 10), daysInMonth(year, month)))}`;
}

/** "2027-01-05" -> "05/01/2027" */
export const brDate = iso => (isIsoDate(iso) ? iso.split('-').reverse().join('/') : '');
/** "2027-01" or "2027-01-05" -> "janeiro de 2027" */
export const monthName = iso => `${MONTHS[+iso.slice(5, 7) - 1]} de ${iso.slice(0, 4)}`;
/** "2027-01-05" -> "5 de janeiro de 2027"; the first day is "1º". */
export const longDate = iso => `${+iso.slice(8, 10)}${iso.endsWith('-01') ? 'º' : ''} de ${monthName(iso)}`;

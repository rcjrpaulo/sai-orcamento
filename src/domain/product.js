// SAMPLE PRODUCT: replace this file. It only exists so that the template can be built and tested.
import { cleanText } from '../core/text.js';

export const LIMITS = { notes: 3 };
export const LIMITS_TEXT = 'A versão gratuita guarda 3 anotações. A completa não tem limite.';

export function parseState(raw) {
  const notes = Array.isArray(raw?.notes) ? raw.notes : [];
  return { notes: notes.map(note => cleanText(note)).filter(Boolean) };
}

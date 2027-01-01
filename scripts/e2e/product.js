// SAMPLE: what a person does in the product. Replace with the real flow.
import { check, click, content, fill, openApp, openTab } from './support.js';

/** `shot(tab, name)` saves a screenshot when SHOTS=folder is set. */
export async function productChecks(browser, { shot }) {
  const log = { external: [], errors: [] };
  const tab = await openTab(browser, log);
  await openApp(tab);
  await fill(tab, 'Anotação', '<img src=x onerror=alert(1)>');
  await click(tab, 'Guardar');
  check('the note appears as text', (await content(tab)).includes('<img src=x'));
  await shot(tab, 'home');
  check('no error or external request', log.errors.length + log.external.length === 0, log.errors.join(' | '));
}

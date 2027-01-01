// Support of the end-to-end test: scoreboard, site generation and a tab that blocks and records external requests.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../build.js';

export const PORT = Number(process.env.PORT) || 8204;
export const ORIGIN = `http://localhost:${PORT}`;
export const config = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
export const BASE = config.basePath;

export const scoreboard = { passed: 0, failures: [] };
export function check(name, condition, detail = '') {
  if (condition) scoreboard.passed++;
  else scoreboard.failures.push(name);
  console.log(`  ${condition ? 'ok' : 'FAILED'}  ${name}${condition || !detail ? '' : `: ${detail}`}`);
}

export const generate = (env = {}, ...argv) =>
  execFileSync(process.execPath, [join(root, 'scripts/build.js'), ...argv], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'ignore', 'inherit'],
  });

/** `log` receives { external, errors }. Nothing reaches third parties during the test. */
export async function openTab(browser, log, { width = 390, height = 844 } = {}) {
  const tab = await browser.newPage();
  await tab.setViewport({ width, height, deviceScaleFactor: 2 });
  await tab.setBypassServiceWorker(false);
  tab.on('request', request => {
    const url = request.url();
    if (!/^(data|blob|about):/.test(url) && new URL(url).origin !== ORIGIN) log.external.push(url);
  });
  tab.on('pageerror', error => log.errors.push(`page error: ${error.message}`));
  tab.on('console', message => message.type() === 'error' && log.errors.push(`console: ${message.text()}`));
  tab.on('dialog', async dialog => {
    log.errors.push(`opened a dialog (possible XSS): ${dialog.message()}`);
    await dialog.dismiss();
  });
  return tab;
}

export const openApp = async (tab, route = '') => {
  await tab.goto(`${ORIGIN}${BASE}/app/#/${route}`, { waitUntil: 'load' });
  await tab.waitForSelector('#app[data-ready="1"]');
};

/** Types in the field with this label, replacing what is there. */
export async function fill(tab, label, value) {
  const id = await tab.evaluate(
    text => [...document.querySelectorAll('label')].find(l => l.textContent === text)?.htmlFor,
    label
  );
  if (!id) throw new Error(`No field "${label}"`);
  const kind = await tab.$eval(`#${id}`, e => e.dataset.kind);
  if (kind === 'select') return tab.select(`#${id}`, value);
  if (kind === 'date' || kind === 'checkbox')
    return tab.$eval(
      `#${id}`,
      (element, v) => {
        if (element.type === 'checkbox') element.checked = v;
        else element.value = v;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
      },
      value
    );
  await tab.$eval(`#${id}`, element => element.select());
  await tab.keyboard.press('Backspace');
  return tab.type(`#${id}`, value);
}

/** Clicks the button or link with this exact text. */
export async function click(tab, text) {
  const found = await tab.evaluate(wanted => {
    const element = [...document.querySelectorAll('button, a')].find(e => e.textContent === wanted);
    element?.scrollIntoView({ block: 'center' });
    element?.click();
    return Boolean(element);
  }, text);
  if (!found) throw new Error(`No button "${text}"`);
  await new Promise(resolve => setTimeout(resolve, 150));
}

export const content = tab => tab.$eval('main', element => element.innerText);

/** True when nothing is wider than the screen. */
export const fits = tab => tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

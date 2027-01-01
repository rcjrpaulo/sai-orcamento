// What every product must prove in a real Chrome: offline use, small screens, CSP and no request to third parties.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../build.js';
import { BASE, ORIGIN, check, content, fits, openApp, openTab } from './support.js';

export async function commonChecks(browser) {
  const log = { external: [], errors: [] };
  const tab = await openTab(browser, log);
  const pages = readFileSync(join(root, 'dist/sitemap.xml'), 'utf8').match(/(?<=<loc>)[^<]+/g);
  const paths = pages.map(url => new URL(url).pathname);
  for (const width of [320, 1280]) {
    await tab.setViewport({ width, height: 800 });
    const tooWide = [];
    for (const path of paths) {
      await tab.goto(ORIGIN + path, { waitUntil: 'load' });
      if (!(await fits(tab))) tooWide.push(path);
    }
    check(`${paths.length} pages fit in ${width} px`, tooWide.length === 0, tooWide.join(', '));
  }

  await openApp(tab);
  await tab.evaluate(() => navigator.serviceWorker.ready.then(r => r.active.state));
  await tab.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await tab.setOfflineMode(true);
  await tab.reload({ waitUntil: 'load' });
  await tab.waitForSelector('#app[data-ready="1"]');
  check('the app opens without internet', (await content(tab)).length > 0);
  await tab.goto(`${ORIGIN}${BASE}/`, { waitUntil: 'load' });
  check('the home page opens without internet', (await tab.$('h1')) !== null);
  await tab.setOfflineMode(false);

  const blocked = await tab.evaluate(
    () =>
      new Promise(resolve => {
        document.addEventListener('securitypolicyviolation', () => resolve(true), { once: true });
        const script = document.createElement('script');
        script.textContent = 'window.injected = true';
        document.head.append(script);
        setTimeout(() => resolve(window.injected !== true), 500);
      })
  );
  check('the CSP blocks an injected script', blocked);
  log.errors = log.errors.filter(error => !/Content Security Policy/.test(error));
  check('no request left the site', log.external.length === 0, log.external.join(', '));
  check('no error in the console', log.errors.length === 0, log.errors.join(' | '));
  await tab.close();
}

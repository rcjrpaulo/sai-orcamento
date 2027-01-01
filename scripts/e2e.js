// End-to-end test in the installed Chrome. Usage: npm run e2e   (SHOTS=folder saves screenshots; PORT=xxxx)
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { chromePath } from './_chrome.js';
import { root } from './build.js';
import { commonChecks } from './e2e/common.js';
import { productChecks } from './e2e/product.js';
import { BASE, PORT, generate, scoreboard } from './e2e/support.js';
import { startServer } from './serve.js';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const shot = async (tab, name, options = {}) => {
  if (shots) await tab.screenshot({ path: join(shots, `${name}.png`), ...options });
};

generate();
const profile = mkdtempSync(join(tmpdir(), 'e2e-'));
const server = await startServer({ folder: join(root, 'dist'), basePath: BASE, port: PORT });
const browser = await puppeteer.launch({ executablePath: chromePath(), userDataDir: profile });
try {
  await productChecks(browser, { shot });
  await commonChecks(browser);
} finally {
  await browser.close();
  await server.close();
  rmSync(profile, { recursive: true, force: true });
}
const { passed, failures } = scoreboard;
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exitCode = failures.length ? 1 : 0;

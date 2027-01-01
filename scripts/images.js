// Draws the icons, the sharing image and the store graphics from src/assets/logo.svg, using the installed Chrome.
// Usage: npm run images  (the result is versioned, so CI does not need Chrome)
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { esc } from '../src/core/text.js';
import { parseContent } from '../src/site/template.js';
import { chromePath } from './_chrome.js';
import { root } from './build.js';

const config = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const { meta } = parseContent(readFileSync(join(root, 'content/home.html'), 'utf8'), 'home');
const logo = `data:image/svg+xml;base64,${readFileSync(join(root, 'src/assets/logo.svg')).toString('base64')}`;

// The logo fills its own square background; the maskable and Android versions shrink it over the theme color.
const icon = (size, scale = 1) =>
  `<body style="margin:0;background:${scale < 1 ? config.themeColor : 'transparent'};display:grid;place-items:center;height:${size}px"><img src="${logo}" style="width:${size * scale}px;height:${size * scale}px"></body>`;
const banner = (
  width,
  height
) => `<body style="margin:0;width:${width}px;height:${height}px;box-sizing:border-box;padding:${height * 0.1}px ${width * 0.07}px;background:${config.themeColor};color:#fff;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;display:flex;gap:${width * 0.05}px;align-items:center">
<img src="${logo}" style="width:${height * 0.42}px;height:${height * 0.42}px;border-radius:${height * 0.09}px;box-shadow:0 ${height * 0.02}px ${height * 0.08}px rgba(0,0,0,.35)">
<div><div style="font-size:${height * 0.13}px;font-weight:800;line-height:1.1">${esc(config.name)}</div><div style="font-size:${height * 0.062}px;line-height:1.35;margin-top:${height * 0.04}px;opacity:.95">${esc(meta.tagline ?? meta.title)}</div></div></body>`;

const assets = join(root, 'src/assets');
const store = join(root, 'docs/play-store');
const launcher = join(root, 'android/app/src/main/res');
mkdirSync(store, { recursive: true });
const images = [
  [join(assets, 'icon-192.png'), 192, 192, icon(192)],
  [join(assets, 'icon-512.png'), 512, 512, icon(512)],
  [join(assets, 'icon-maskable-512.png'), 512, 512, icon(512, 0.72)],
  [join(assets, 'apple-touch-icon.png'), 180, 180, icon(180, 0.9)],
  [join(assets, 'og.png'), 1200, 630, banner(1200, 630)],
  [join(store, 'icon-512.png'), 512, 512, icon(512, 0.9)],
  [join(store, 'feature-graphic-1024x500.png'), 1024, 500, banner(1024, 500)],
  ...[
    ['mdpi', 108],
    ['hdpi', 162],
    ['xhdpi', 216],
    ['xxhdpi', 324],
    ['xxxhdpi', 432],
  ].map(([density, size]) => [
    join(launcher, `mipmap-${density}`, 'ic_launcher_foreground.png'),
    size,
    size,
    icon(size, 0.6),
  ]),
];

const profile = mkdtempSync(join(tmpdir(), 'images-'));
const browser = await puppeteer.launch({ executablePath: chromePath(), userDataDir: profile });
try {
  const tab = await browser.newPage();
  for (const [path, width, height, html] of images) {
    mkdirSync(join(path, '..'), { recursive: true });
    await tab.setViewport({ width, height });
    await tab.setContent(html, { waitUntil: 'load' });
    await tab.screenshot({ path, omitBackground: true });
  }
  console.log(`${images.length} images drawn`);
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
}

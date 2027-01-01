// Finds the Chrome installed on the machine (we do not download a browser). CHROME_PATH takes priority.
import { existsSync } from 'node:fs';

export function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  const found = candidates.find(c => existsSync(c));
  if (!found) throw new Error('Chrome not found. Set its path in the CHROME_PATH variable.');
  return found;
}

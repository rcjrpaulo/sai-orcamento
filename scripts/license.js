// Owner's tool: creates the key pair and the license keys. The private key never enters the repository.
//   npm run license -- create-keys <folder outside the repository>
//   npm run license -- "Name of the buyer"            (LICENSE_KEY=path of the private key)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localIso } from '../src/core/dates.js';
import { signLicense } from '../src/core/license.js';
import { cleanText } from '../src/core/text.js';
import { root } from './build.js';

export async function createKeys(folder) {
  const target = resolve(folder);
  if ((target + sep).startsWith(root + sep)) throw new Error('Choose a folder outside the repository.');
  const file = join(target, 'license-private.json');
  if (existsSync(file)) throw new Error(`${file} already exists. Replacing it would invalidate the next licenses.`);
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  mkdirSync(target, { recursive: true, mode: 0o700 });
  writeFileSync(file, JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)), { mode: 0o600 });
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { file, publicJwk: { kty, crv, x, y } };
}

export async function issue(holder, { app, keyFile, date = localIso() }) {
  const name = cleanText(holder, 80);
  if (!name) throw new Error('Inform the name of the buyer.');
  return signLicense({ app, holder: name, date }, JSON.parse(readFileSync(keyFile, 'utf8')));
}

/* c8 ignore start -- command line, covered by the functions above */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [first, second] = process.argv.slice(2);
  const { slug } = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
  if (first === 'create-keys' && second) {
    const { file, publicJwk } = await createKeys(second);
    console.log(`Private key: ${file} (make a backup)\nlicensePublicKey: ${JSON.stringify(publicJwk)}`);
  } else if (first && process.env.LICENSE_KEY)
    console.log(await issue(first, { app: slug, keyFile: process.env.LICENSE_KEY }));
  else {
    console.error(
      'Usage: npm run license -- create-keys <folder> | LICENSE_KEY=<file> npm run license -- "Buyer name"'
    );
    process.exitCode = 1;
  }
}
/* c8 ignore stop */

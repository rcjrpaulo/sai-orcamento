// Offline license: a short text signed with the owner's private key (ECDSA P-256). The app only holds the public
// key, so it can check a license without a server and nobody can make one without the private key.

const encoder = new TextEncoder();
const toBase64Url = bytes =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromBase64Url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNATURE = { name: 'ECDSA', hash: 'SHA-256' };

/** Creates the key text. Used by scripts/license.js, on the owner's machine, and by the tests. */
export async function signLicense({ app, holder, date }, privateJwk, subtle = globalThis.crypto.subtle) {
  const key = await subtle.importKey('jwk', privateJwk, ALGORITHM, false, ['sign']);
  const body = toBase64Url(encoder.encode(JSON.stringify({ app, holder, date })));
  const signature = new Uint8Array(await subtle.sign(SIGNATURE, key, encoder.encode(body)));
  return `${body}.${toBase64Url(signature)}`;
}

/** Returns { holder, date } when the key is authentic and belongs to this app; otherwise null. Never throws. */
export async function readLicense(text, { app, publicJwk }, subtle = globalThis.crypto?.subtle) {
  const compact = String(text ?? '').replace(/\s/g, '');
  if (!subtle || !publicJwk || compact.length > 1000 || !/^[\w-]+\.[\w-]+$/.test(compact)) return null;
  const [body, signature] = compact.split('.');
  try {
    const key = await subtle.importKey('jwk', publicJwk, ALGORITHM, false, ['verify']);
    const valid = await subtle.verify(SIGNATURE, key, fromBase64Url(signature), encoder.encode(body));
    if (!valid) return null;
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
    return data.app === app ? { holder: String(data.holder), date: String(data.date) } : null;
  } catch {
    return null;
  }
}

/**
 * What this copy can do. While sales are off everything is open: a limit nobody can pay to remove would be a dead end.
 * `limits` comes from the product ({ clients: 10 }). Existing records are never blocked, only new ones.
 */
export function createPlan({ salesOn, license, limits }) {
  const full = !salesOn || Boolean(license);
  return {
    full,
    limits,
    canAdd: (name, currentCount) => full || currentCount < limits[name],
    left: (name, currentCount) => (full ? Infinity : Math.max(0, limits[name] - currentCount)),
  };
}

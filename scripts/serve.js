// Local server for development and tests only: serves dist/ under the basePath, like GitHub Pages.
// Usage: npm run serve  (port 8204; PORT=xxxx changes it). Listens only on 127.0.0.1.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const fileInfo = path => stat(path).catch(() => null);

/** Decides the response for a path: { code, body, type } or { to } when it is a redirect. */
async function resolve(url, base, basePath) {
  let path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  if (basePath && path === basePath) return { to: basePath + '/' };
  if (basePath && !path.startsWith(basePath + '/')) return { code: 404, body: 'Outside the basePath ' + basePath };
  path = path.slice(basePath.length);
  let file = normalize(join(base, path));
  if (file !== base && !file.startsWith(base + sep)) return { code: 403, body: 'Forbidden' }; // no ../
  let info = await fileInfo(file);
  if (info && info.isDirectory()) {
    if (!path.endsWith('/')) return { to: basePath + path + '/' };
    file = join(file, 'index.html');
    info = await fileInfo(file);
  }
  if (!info || !info.isFile()) {
    const body = await readFile(join(base, '404.html')).catch(() => 'Page not found');
    return { code: 404, body, type: MIME_TYPES['.html'] };
  }
  return { code: 200, body: await readFile(file), type: MIME_TYPES[extname(file)] || 'application/octet-stream' };
}

/** Starts the server and returns { url, close() }. */
export function startServer({ folder, basePath = '', port = 8204 }) {
  const base = normalize(folder);
  const srv = createServer(async (req, res) => {
    const respond = ({ code, body, type = 'text/plain; charset=utf-8' }) => {
      res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' && code === 200 ? '' : body);
    };
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return respond({ code: 405, body: 'Method not allowed' });
      const r = await resolve(req.url, base, basePath);
      if (r.to) {
        res.writeHead(301, { Location: r.to });
        return res.end();
      }
      respond(r);
    } catch {
      respond({ code: 400, body: 'Invalid request' });
    }
  });
  return new Promise((ok, fail) => {
    srv.once('error', fail);
    srv.listen(port, '127.0.0.1', () =>
      ok({ url: `http://localhost:${port}${basePath}`, close: () => new Promise(r => srv.close(r)) })
    );
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
  const port = Number(process.env.PORT) || 8204;
  const s = await startServer({ folder: join(root, 'dist'), basePath: cfg.basePath || '', port });
  console.log(`Serving dist/ at ${s.url}/  (Ctrl+C to stop)`);
}

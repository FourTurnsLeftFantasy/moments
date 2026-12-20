// Serves the swipe page (the root index.html) on http://localhost:5180/.
// `node scripts/serve-swipe.mjs --check` only checks that index.html exists (exit 1 if not).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexPath = path.join(root, 'index.html');
const PORT = Number(process.env.SWIPE_PORT) || 5180;

if (!fs.existsSync(indexPath)) {
  console.error(`[swipe] index.html not found at ${indexPath}`);
  process.exit(1);
}
if (process.argv.includes('--check')) process.exit(0);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// Only index.html and .nojekyll are served; nothing else in the repo is exposed.
const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    // bad encoding: fall through to 404
    pathname = '/bad';
  }
  const name = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (name !== 'index.html' && name !== '.nojekyll') {
    res.writeHead(404).end('Not found');
    return;
  }
  fs.readFile(path.join(root, name), (err, data) => {
    if (err) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] || 'text/plain' });
    res.end(data);
  });
});
server.on('error', (e) => {
  console.error(`[swipe] ${e.message}`);
  process.exit(1);
});
server.listen(PORT, () => console.log(`[swipe] http://localhost:${PORT}/`));

const stop = () => {
  server.close(() => process.exit(0));
  server.closeAllConnections?.();
  setTimeout(() => process.exit(0), 500).unref();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

/* Derby at Dusk — local play-test server.
   Serves game/ at http://localhost:8080 so the game can be played in a
   desktop browser exactly as a static host would serve it. Not part of the
   entry's game/ or its dossier. */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const gameDir = join(import.meta.dirname, 'game');
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = join(gameDir, url === '/' ? 'index.html' : url);
  if (!file.startsWith(gameDir) || !existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});

server.listen(8080, '127.0.0.1', () => {
  console.log('Derby at Dusk at http://localhost:8080 — open it in a desktop browser.');
});

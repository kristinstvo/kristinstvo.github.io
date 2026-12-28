// Loopback-only preview. The second port simulates a slow image server without shipping delays.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('dist/', import.meta.url));
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  png: 'image/png',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  avif: 'image/avif',
  ico: 'image/x-icon',
  xml: 'application/xml',
};
for (const slow of [false, true]) {
  const port = Number(process.env.PORT || 4302) + Number(slow);
  createServer((req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = resolve(root, '.' + path + (path.endsWith(sep) ? 'index.html' : ''));
      if (!file.startsWith(root) || !statSync(file).isFile()) throw Error();
      const send = () => {
        if (res.destroyed) return;
        res.writeHead(200, {
          'Content-Type': types[extname(file).slice(1)] || 'application/octet-stream',
          'Cache-Control': path.startsWith('/media/') ? 'private, max-age=60' : 'no-cache',
        });
        createReadStream(file)
          .on('error', () => res.destroy())
          .pipe(res);
      };
      if (
        slow &&
        path.startsWith('/media/') &&
        req.headers.referer &&
        !['/', '/photos/'].includes(new URL(req.headers.referer).pathname)
      ) {
        setTimeout(send, 2100 + Math.random() * 1700);
      } else send();
    } catch {
      res.writeHead(404).end();
    }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'));
}

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Stable localhost port per repo path, so the page URL — and therefore the
 * localStorage key for the chosen Ollama model — stays the same across runs.
 */
export function portForPath(target) {
  let h = 2166136261;
  for (const ch of path.resolve(target)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return 8000 + (h >>> 0) % 1000;
}

/**
 * Serve one static HTML file on 127.0.0.1. The page still has no external
 * assets — this only gives it an http:// origin, which local Ollama trusts
 * by default (a file:// page sends an opaque `null` origin that it rejects).
 * Falls back to an ephemeral port if the preferred one is taken.
 */
export function serveHtml(filePath, preferredPort) {
  const html = fs.readFileSync(filePath);
  const server = http.createServer((req, res) => {
    const route = (req.url || '/').split('?')[0];
    if (route === '/' || route === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
    }
  });
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      if (preferredPort && err.code === 'EADDRINUSE') {
        server.removeListener('error', onError);
        server.listen(0, '127.0.0.1', () => finish());
        return;
      }
      reject(err);
    };
    const finish = () => resolve({
      server,
      url: `http://127.0.0.1:${server.address().port}/`,
    });
    server.once('error', onError);
    server.listen(preferredPort || 0, '127.0.0.1', finish);
  });
}

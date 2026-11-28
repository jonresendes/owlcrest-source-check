'use strict';
// Local test server (and an alternative to the Cloudflare reader if you ever host on a Node service).
// Run: node server.js   then open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const { analyse } = require('./lib/analyse');
const fetcher = require('./lib/fetch-node');

const PORT = Number(process.env.PORT) || 3000;
const SITE = path.join(__dirname, '..', 'site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain; charset=utf-8' };

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/analyse') {
    const cors = { 'access-control-allow-origin': req.headers.origin || '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (req.method === 'OPTIONS') return send(res, 204, '', cors);
    if (req.method !== 'POST') return send(res, 405, { error: { code: 'METHOD', message: 'Use POST.' } }, cors);
    let raw = '', size = 0, tooBig = false;
    req.on('data', (c) => { size += c.length; if (size > 400000) { tooBig = true; req.destroy(); } else raw += c; });
    req.on('end', async () => {
      if (tooBig) return;
      let input;
      try { input = JSON.parse(raw || '{}'); } catch (e) { return send(res, 400, { error: { code: 'BAD_JSON', message: 'The request could not be read.' } }, cors); }
      try { send(res, 200, await analyse(input, fetcher), cors); }
      catch (e) {
        if (e && e.code) return send(res, 422, { error: { code: e.code, message: e.message } }, cors);
        console.error(e); send(res, 500, { error: { code: 'SERVER', message: 'Something went wrong while checking that page. Try the paste option.' } }, cors);
      }
    });
    return;
  }
  let rel = decodeURIComponent(u.pathname); if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(SITE, rel));
  if (!file.startsWith(SITE + path.sep)) return send(res, 403, 'Forbidden', { 'content-type': 'text/plain' });
  fs.readFile(file, (err, data) => err ? send(res, 404, 'Not found', { 'content-type': 'text/plain' }) : send(res, 200, data, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }));
});
if (require.main === module) server.listen(PORT, () => console.log(`Source Check test server: http://localhost:${PORT}`));
module.exports = server;

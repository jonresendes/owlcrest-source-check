'use strict';
// Tests the built Cloudflare reader file (reader/worker.js) by calling it the way Cloudflare does.
// Reading real pages is covered by test/run.js, which exercises the same engine code.
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
(async () => {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', '..', 'reader', 'worker.js')).href)).default;
  const ORIGIN = 'https://jonresendes.github.io';
  const call = (method, body, origin) => worker.fetch(new Request('https://reader.example/', { method, headers: origin ? { origin, 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }), {});
  let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } };
  const text = 'Tap water in Canada is tested regularly. According to a 2023 report, 99 percent of samples met the guidelines. '.repeat(12);

  await t('health check answers', async () => { const r = await call('GET'); assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).ok, true); });
  await t('preflight from the GitHub Pages site is allowed', async () => { const r = await call('OPTIONS', null, ORIGIN); assert.strictEqual(r.status, 204); assert.strictEqual(r.headers.get('access-control-allow-origin'), ORIGIN); });
  await t('other sites are refused', async () => { const r = await call('POST', { url: 'example.org', pastedText: text }, 'https://someone-else.example'); assert.strictEqual(r.status, 403); assert.strictEqual(r.headers.get('access-control-allow-origin'), null); });
  await t('extra origins can be added with the ALLOWED_ORIGINS setting', async () => { const r = await worker.fetch(new Request('https://reader.example/', { method: 'OPTIONS', headers: { origin: 'https://my-school.example' } }), { ALLOWED_ORIGINS: 'https://my-school.example' }); assert.strictEqual(r.status, 204); });
  await t('analyses pasted text', async () => { const r = await call('POST', { url: 'example.org/a', question: 'tap water', pastedText: text }, ORIGIN); const j = await r.json(); assert.strictEqual(r.status, 200); assert.strictEqual(j.criteria.length, 23); assert.strictEqual(j.mode, 'pasted'); });
  await t('private addresses are refused before any request is made', async () => { for (const url of ['http://127.0.0.1/admin', 'http://localhost/x', 'http://192.168.1.1/', 'https://example.org:8443/']) { const r = await call('POST', { url }, ORIGIN); const j = await r.json(); assert.strictEqual(r.status, 422, url); assert.strictEqual(j.error.code, 'BAD_URL', url); } });
  await t('bad requests get clear errors', async () => { const r = await worker.fetch(new Request('https://reader.example/', { method: 'POST', headers: { origin: ORIGIN }, body: '{oops' }), {}); assert.strictEqual(r.status, 400); assert.strictEqual((await call('PUT', {}, ORIGIN)).status, 405); });
  console.log(`\n${n} reader checks passed${process.exitCode ? ', some FAILED' : ''}`);
})();

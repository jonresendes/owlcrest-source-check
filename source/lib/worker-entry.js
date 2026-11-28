'use strict';
// OwlCrest Source Check — page reader for Cloudflare Workers.
// It reads a web page on the student's behalf (a browser is not allowed to), runs the CRAAP
// checks and returns the result. It stores nothing.
const { analyse } = require('./analyse');
const { makeFetcher, basicGuard } = require('./fetcher');

// Sites allowed to use this reader. Add your own address if you host the app somewhere else.
const ALLOWED_ORIGINS = ['https://jonresendes.github.io', 'http://localhost:3000', 'http://127.0.0.1:3000'];

const fetcher = makeFetcher(async (u) => { basicGuard(u); });

function reply(status, body, origin) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', vary: 'origin' };
  if (origin) { headers['access-control-allow-origin'] = origin; headers['access-control-allow-headers'] = 'content-type'; headers['access-control-allow-methods'] = 'POST, OPTIONS'; headers['access-control-max-age'] = '86400'; }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

async function handle(request, env) {
  const extra = env && env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean) : [];
  const allowed = ALLOWED_ORIGINS.concat(extra);
  const origin = request.headers.get('origin') || '';
  const ok = allowed.includes(origin) ? origin : '';
  if (request.method === 'OPTIONS') return reply(ok ? 204 : 403, { error: { code: 'ORIGIN', message: 'This site is not allowed to use the reader.' } }, ok);
  if (request.method === 'GET') return reply(200, { ok: true, service: 'OwlCrest Source Check reader' }, ok);
  if (request.method !== 'POST') return reply(405, { error: { code: 'METHOD', message: 'Use POST.' } }, ok);
  if (!ok) return reply(403, { error: { code: 'ORIGIN', message: 'This site is not allowed to use the reader. Add its address to ALLOWED_ORIGINS in the worker.' } }, '');
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 400000) return reply(413, { error: { code: 'TOO_BIG', message: 'That is too much text. Paste a shorter section.' } }, ok);
    input = JSON.parse(raw || '{}');
  } catch (e) { return reply(400, { error: { code: 'BAD_JSON', message: 'The request could not be read.' } }, ok); }
  try { return reply(200, await analyse(input, fetcher), ok); }
  catch (e) {
    if (e && e.code) return reply(422, { error: { code: e.code, message: e.message } }, ok);
    return reply(500, { error: { code: 'SERVER', message: 'Something went wrong while checking that page. Try the paste option.' } }, ok);
  }
}
module.exports = { handle, ALLOWED_ORIGINS };

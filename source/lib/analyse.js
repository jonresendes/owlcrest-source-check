'use strict';
// Runs anywhere (Node, Cloudflare Worker, browser). Orchestrates one evaluation: read the page, read a few supporting pages
// (About, Contact, author, editorial policy), test a sample of links, run the CRAAP checks.

const { extract } = require('./extract');
const { FetchError } = require('./fetcher');
const { evaluate } = require('./craap');

const VERSION = '1.1.0';
const fail = (code, message) => { throw new FetchError(code, message); };

function normaliseUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) fail('BAD_URL', 'Enter the web address of the source.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { fail('BAD_URL', 'That does not look like a web address. Copy the full link from your browser.'); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) fail('BAD_URL', 'That does not look like a web address. Copy the full link from your browser.');
  u.hash = '';
  return u.href;
}

const SUPPORT = [
  ['about', /^(about( us)?|about the|who we are|our (mission|story|team)|mission)\b/i, /\/(about|about-us|who-we-are|our-mission|mission|our-story)\/?$/i],
  ['contact', /^contact( us)?\b/i, /\/(contact|contact-us)\/?$/i],
  ['editorial', /\b(editorial (policy|standards|guidelines)|corrections|ethics|standards|fact.?check)/i, /\/(editorial|standards|corrections|ethics)[-\w]*\/?$/i],
];

async function readSupport(get, kind, href, timeout) {
  try {
    const r = await get(href, { timeout, max: 600000 });
    if (r.status !== 200 || !r.body) return null;
    return { kind, url: r.url, page: extract(r.body, r.url) };
  } catch (e) { return null; }
}

// fetcher = { get, robotsAllows, checkLinks } from fetcher.js. It is not needed for pasted text.
async function analyse(input, fetcher) {
  const question = String(input.question || '').slice(0, 500);
  const need = ['fast', 'medium', 'timeless'].includes(input.need) ? input.need : 'medium';
  const url = normaliseUrl(input.url);
  const started = Date.now();

  if (input.pastedText && String(input.pastedText).trim().length > 0) {
    const txt = String(input.pastedText).slice(0, 200000);
    const html = '<html><head><title></title></head><body><article>' + txt.split(/\n{2,}|\r?\n/).map((p) => '<p>' + p.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>').join('') + '</article></body></html>';
    const page = extract(html, url);
    const out = evaluate({ page, url, question, need, pasted: true });
    return { version: VERSION, url, finalUrl: url, mode: 'pasted', analysedAt: new Date().toISOString(), pagesRead: [], ...out };
  }

  if (!fetcher) fail('NO_READER', 'Link reading is not available here. Paste the article text instead.');
  const { get, robotsAllows, checkLinks } = fetcher;
  if (!(await robotsAllows(url))) fail('ROBOTS', 'This website asks automated tools not to read this page. You can still evaluate it: paste the article text instead.');
  const res = await get(url, { timeout: 7000 });
  if (res.status === 401 || res.status === 403 || res.status === 429) fail('BLOCKED', 'This website blocked the check (it may need a login or it turns away automated tools). Paste the article text instead.');
  if (res.status === 404 || res.status === 410) fail('NOT_FOUND', 'That page does not exist any more (error ' + res.status + '). Check the link.');
  if (res.status >= 400) fail('UNREACHABLE', 'The website returned an error (' + res.status + '). Try again later, or paste the article text instead.');
  if (res.type && /pdf|image\/|video\/|audio\/|octet-stream|msword|officedocument/.test(res.type)) fail('NOT_HTML', 'That link is a file (such as a PDF), not a web page. Open it, copy the text, and use the paste option.');
  if (!res.body || res.body.length < 200) fail('EMPTY', 'The page came back empty. It may build its content with scripts. Paste the article text instead.');

  const page = extract(res.body, res.url);
  const host = new URL(res.url).hostname.replace(/^www\./, '');
  const sameSite = (l) => l.kind === 'web' && (l.host === host || l.host.endsWith('.' + host) || host.endsWith('.' + l.host));

  const wanted = [];
  for (const [kind, textRe, pathRe] of SUPPORT) {
    const l = page.links.find((x) => sameSite(x) && x.href !== res.url && (textRe.test(x.text) || pathRe.test(x.path)));
    if (l) wanted.push([kind, l.href]);
    else if (kind === 'about') wanted.push([kind, new URL('/about', res.url).href]);
  }
  const authorLink = page.links.find((x) => sameSite(x) && x.href !== res.url && (/\bauthor\b/i.test(x.rel) || /\/(authors?|people|staff|contributors?|profile|by)\/[^/]+\/?$/i.test(x.path)));
  if (authorLink) wanted.push(['author', authorLink.href]);

  const seen = new Set([res.url]);
  const sample = [];
  for (const l of page.mainLinks.filter((x) => x.kind === 'web')) {
    if (seen.has(l.href) || /\.(jpg|jpeg|png|gif|webp|svg|zip|mp4|mp3)$/i.test(l.path)) continue;
    seen.add(l.href); sample.push(l.href);
    if (sample.length >= 10) break;
  }

  const left = Math.max(2500, 9500 - (Date.now() - started));
  const [supports, linkResults] = await Promise.all([
    Promise.all(wanted.map(([k, h]) => readSupport(get, k, h, Math.min(4500, left)))),
    checkLinks(sample, { timeout: Math.min(4000, left) }),
  ]);
  const extras = {};
  supports.filter(Boolean).forEach((s) => { if (!extras[s.kind]) extras[s.kind] = s; });

  const out = evaluate({ page, url: res.url, question, need, linkResults, headers: res.headers, extras });
  return {
    version: VERSION, url, finalUrl: res.url, mode: 'crawl', analysedAt: new Date().toISOString(),
    pagesRead: [{ kind: 'source', url: res.url }].concat(Object.values(extras).map((s) => ({ kind: s.kind, url: s.url }))),
    linksTested: linkResults.length, ...out,
  };
}

module.exports = { analyse, normaliseUrl, VERSION };

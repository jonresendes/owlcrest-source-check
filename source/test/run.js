'use strict';
// Engine tests. Starts a small local "website" and analyses its pages.
// Run with: npm test   (sets ALLOW_PRIVATE=1 so the local test site can be fetched)
process.env.ALLOW_PRIVATE = '1';
const http = require('http');
const assert = require('assert');
const fetcher = require('../lib/fetch-node');
const engine = require('../lib/analyse');
const analyse = (input) => engine.analyse(input, fetcher);
const { parseDate } = require('../lib/craap');
const { isPrivateIp, basicGuard } = require('../lib/fetcher');

const GOOD = `<!doctype html><html lang="en"><head><title>How Microplastics Reach the Great Lakes | Lakeshore Science Review</title>
<meta property="og:site_name" content="Lakeshore Science Review"><meta property="og:title" content="How Microplastics Reach the Great Lakes">
<meta property="og:type" content="article"><meta name="description" content="A plain-language review of research on microplastics in the Great Lakes.">
<meta property="article:published_time" content="2025-03-14T09:00:00Z"><meta property="article:modified_time" content="2026-01-20T10:00:00Z">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"How Microplastics Reach the Great Lakes","author":{"@type":"Person","name":"Amara Okafor","jobTitle":"Environmental scientist","url":"/authors/amara-okafor"},"publisher":{"@type":"Organization","name":"Lakeshore Science Review"},"datePublished":"2025-03-14"}</script>
</head><body><nav><a href="/">Home</a> <a href="/about">About us</a> <a href="/contact">Contact</a> <a href="/editorial-standards">Editorial standards</a></nav>
<article><header><h1>How Microplastics Reach the Great Lakes</h1><p class="byline">By <a rel="author" href="/authors/amara-okafor">Amara Okafor</a></p></header>
<p>Microplastics are plastic pieces smaller than five millimetres, and researchers have found them in all five Great Lakes. According to a study published in a peer-reviewed journal, about 22 million pounds of plastic enter the lakes each year.</p>
<p>Most of the plastic pollution begins on land. Rain washes litter into storm drains, and rivers carry it to the lakes. Researchers at a regional university found that 80 percent of the samples collected near cities contained fibres from clothing.</p>
<p>Wastewater treatment plants remove many particles, but not all of them. A 2023 survey of treatment plants reported that small fibres pass through filters and reach open water, where fish and birds can swallow them.</p>
<p>Scientists are still studying how microplastics affect human health. The evidence so far is limited, and several research groups say more long-term data are needed before firm conclusions can be drawn.</p>
<p>Communities can reduce microplastics by improving storm-water systems and by cutting single-use plastic. For example, some cities have installed filters on storm drains, and early data from one pilot project showed a 40 percent drop in litter reaching the shore.</p>
<p>Readers can check the original research through the links below: the <a href="/ok-1">water quality report</a>, the <a href="/ok-2">treatment plant survey</a> and the <a href="/broken">pilot project summary</a>.</p>
<h2>References</h2><p>Sources for this article are listed with links to the original reports and data tables for verification purposes.</p>
</article><footer>Contact: editor@lakeshore.example · 416-555-0134 · © 2026</footer></body></html>`;

const ABOUT = `<html><head><title>About</title></head><body><main><h1>About us</h1><p>Lakeshore Science Review is an independent non-profit founded in 2011 to explain environmental research to the public. Our mission is to report science accurately and clearly.</p><p>Every article is fact-checked and reviewed by an editor before it is published, and corrections are posted openly.</p></main></body></html>`;
const AUTHOR = `<html><body><main><h1>Amara Okafor</h1><p>Amara Okafor is an environmental scientist with a PhD in freshwater ecology from a Canadian university and has written about water quality for ten years.</p></main></body></html>`;

const BAD = `<html><head><title>The SHOCKING Truth About Tap Water</title></head><body><div>
<h1>The SHOCKING Truth About Tap Water!!</h1>
<p>Everyone knows that tap water is a disaster, and the mainstream media will never tell you the truth about it! They dont want you to know what is realy in your glass. Wake up!</p>
<p>I think the goverment has been hiding this for years, and in my opinion it is a total cover-up. It is obviously the the worst scandal ever, and no one can deny it. You should definately stop drinking it today!!</p>
<p>Our PureFlow filter is the only way to protect your family. Buy now and get free shipping with a limited time discount of 50% off. Add to cart today for just $49.99 and use the promo code SAFE at checkout. Money-back guaranteed!</p>
<p>Thousands of people have already switched to PureFlow and they feel amazing. Do not wait untill it is too late, because the corrupt elites will always lie to you. Order now and see the unbelievable difference for yourself!</p>
<p>Shop now for our products and tell your friends about this miracle before the offer ends. This is a proven fact and it is 100% safe. Order today and save big on pricing for the whole family!</p>
</div></body></html>`;

const site = http.createServer((req, res) => {
  const p = req.url;
  const html = (b) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(req.method === 'HEAD' ? '' : b); };
  if (p === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /private/\n'); }
  if (p === '/good') return html(GOOD);
  if (p === '/about') return html(ABOUT);
  if (p === '/authors/amara-okafor') return html(AUTHOR);
  if (p === '/contact') return html('<html><body><main><h1>Contact</h1><p>Write to us at 100 Lakeshore Road, Toronto, ON M5V 2T6 or email editor@lakeshore.example with questions about our reporting.</p></main></body></html>');
  if (p === '/editorial-standards') return html('<html><body><main><p>Our editorial policy: every article is fact-checked before publication.</p></main></body></html>');
  if (p === '/ok-1' || p === '/ok-2') return html('<html><body>ok</body></html>');
  if (p === '/bad') return html(BAD);
  if (p === '/private/x') return html(GOOD);
  if (p === '/file.pdf') { res.writeHead(200, { 'content-type': 'application/pdf' }); return res.end('%PDF-1.4'); }
  if (p === '/moved') { res.writeHead(302, { location: '/good' }); return res.end(); }
  res.writeHead(404, { 'content-type': 'text/html' }); res.end('<html><body>Not found</body></html>');
});

const flags = (r) => Object.fromEntries(r.criteria.map((c) => [c.id, c.flag]));
const show = (r) => r.criteria.map((c) => `  ${c.id.padEnd(4)} ${c.flag.padEnd(9)} ${c.summary}`).join('\n');

(async () => {
  await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${site.address().port}`;
  let passed = 0;
  const t = (name, fn) => { try { fn(); passed++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } };

  const good = await analyse({ url: base + '/good', question: 'How do microplastics affect the Great Lakes?', need: 'fast' });
  console.log('\nGOOD PAGE\n' + show(good) + '\n');
  const g = flags(good);
  t('23 criteria (every handout question), all five letters', () => { assert.strictEqual(good.criteria.length, 23); assert.deepStrictEqual([...new Set(good.criteria.map((c) => c.letter))], ['C', 'R', 'A', 'Ac', 'P']); });
  t('good: dates found', () => { assert.deepStrictEqual(good.meta.published, { y: 2025, m: 3, d: 14 }); assert.deepStrictEqual(good.meta.modified, { y: 2026, m: 1, d: 20 }); assert.strictEqual(g.C1, 'strong'); assert.strictEqual(g.C2, 'strong'); assert.strictEqual(g.C3, 'strong'); });
  t('good: broken link detected (2 of 3 working)', () => { const c = good.criteria.find((x) => x.id === 'C4'); assert.match(c.summary, /2 of 3/); assert.strictEqual(c.flag, 'adequate'); assert.match(c.evidence.join(' '), /Broken: .*\/broken/); });
  t('good: author, publisher, title', () => { assert.strictEqual(good.meta.authors[0].name, 'Amara Okafor'); assert.strictEqual(good.meta.authors.length, 1); assert.strictEqual(good.meta.siteName, 'Lakeshore Science Review'); assert.strictEqual(good.meta.title, 'How Microplastics Reach the Great Lakes'); assert.strictEqual(g.A1, 'strong'); });
  t('good: credentials, contact, review found', () => { assert.strictEqual(g.A2, 'adequate'); assert.strictEqual(g.A4, 'strong'); assert.strictEqual(g.Ac3, 'adequate'); });
  t('good: support pages read', () => { const kinds = good.pagesRead.map((p) => p.kind); ['about', 'contact', 'author', 'editorial'].forEach((k) => assert.ok(kinds.includes(k), k)); });
  t('good: relevance, tone, spelling, purpose', () => { assert.strictEqual(g.Ac6, 'adequate'); assert.strictEqual(g.R1, 'strong'); assert.strictEqual(g.Ac5, 'strong'); assert.strictEqual(g.P1, 'strong'); assert.strictEqual(g.P2, 'strong'); assert.ok(['strong', 'adequate'].includes(g.Ac1)); });
  t('good: judgement items stay with the student', () => ['R2', 'R4', 'R5', 'A3', 'Ac4'].forEach((id) => assert.strictEqual(g[id], 'judge', id)));
  t('good: checkable claims picked', () => assert.ok(good.claims.length >= 2));

  const site2 = http.createServer((req, res) => { if (req.url === '/bad') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(BAD); } res.writeHead(404); res.end('no'); });
  await new Promise((ok) => site2.listen(0, '127.0.0.1', ok));
  const bad = await analyse({ url: `http://127.0.0.1:${site2.address().port}/bad`, question: 'How do microplastics affect the Great Lakes?', need: 'fast' });
  console.log('\nWEAK PAGE\n' + show(bad) + '\n');
  const b = flags(bad);
  t('bad: no date, no author, no contact, no review', () => ['C1', 'A1', 'A2', 'A4', 'Ac3', 'P2'].forEach((id) => assert.strictEqual(b[id], 'missing', id)));
  t('bad: weak sourcing, tone, purpose, relevance', () => ['Ac1', 'Ac5', 'P1', 'R1'].forEach((id) => assert.strictEqual(b[id], 'weak', id)));
  t('bad: purpose is to sell', () => assert.match(bad.criteria.find((c) => c.id === 'P1').summary, /sell/));
  t('bad: misspellings and repeated word found', () => { const e = bad.criteria.find((c) => c.id === 'Ac6').evidence.join(' '); assert.match(e, /goverment/); assert.match(e, /the the/); });
  t('bad: no undefined/NaN text anywhere', () => assert.ok(!/undefined|NaN|\[object/.test(JSON.stringify([good, bad]))));

  const pasted = await analyse({ url: 'example.org/article', question: 'tap water safety', need: 'medium', pastedText: BAD.replace(/<[^>]+>/g, '\n') });
  t('pasted text mode works and says what it could not check', () => { assert.strictEqual(pasted.mode, 'pasted'); assert.strictEqual(flags(pasted).C4, 'missing'); assert.ok(pasted.limits.length); assert.strictEqual(pasted.criteria.length, 23); });

  const moved = await analyse({ url: base + '/moved', question: '', need: 'timeless' });
  t('redirects are followed; empty question handled', () => { assert.ok(moved.finalUrl.endsWith('/good')); assert.strictEqual(flags(moved).R1, 'judge'); assert.strictEqual(flags(moved).C3, 'adequate'); });

  const errs = {};
  for (const [k, u] of [['robots', base + '/private/x'], ['missing', base + '/nope'], ['pdf', base + '/file.pdf'], ['bad', 'not a url'], ['ftp', 'ftp://example.org/x']]) {
    try { await analyse({ url: u }); errs[k] = 'no error'; } catch (e) { errs[k] = e.code; }
  }
  t('friendly errors: robots, 404, PDF, bad address', () => assert.deepStrictEqual(errs, { robots: 'ROBOTS', missing: 'NOT_FOUND', pdf: 'NOT_HTML', bad: 'BAD_URL', ftp: 'BAD_URL' }));

  let noReader = ''; try { await engine.analyse({ url: 'https://example.org/a' }, null); } catch (e) { noReader = e.code; }
  const local = await engine.analyse({ url: 'https://example.org/a', pastedText: BAD.replace(/<[^>]+>/g, '\n') }, null);
  t('without a reader: links say NO_READER, pasted text still works', () => { assert.strictEqual(noReader, 'NO_READER'); assert.strictEqual(local.criteria.length, 23); });
  t('private addresses are recognised', () => { ['127.0.0.1', '10.1.2.3', '192.168.0.5', '172.20.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1'].forEach((ip) => assert.ok(isPrivateIp(ip), ip)); ['8.8.8.8', '142.250.1.1', '2607:f8b0::1'].forEach((ip) => assert.ok(!isPrivateIp(ip), ip)); });
  t('address guard used by the reader refuses private and odd addresses', () => {
    const bad = ['http://127.0.0.1/x', 'http://localhost/x', 'http://10.0.0.5/', 'http://printer.local/', 'https://example.org:8443/', 'https://user:pw@example.org/', 'ftp://example.org/', 'http://[::1]/', 'http://intranet/'];
    bad.forEach((u) => assert.throws(() => basicGuard(new URL(u)), u));
    ['https://www.canada.ca/en.html', 'http://example.org/', 'https://8.8.8.8/'].forEach((u) => assert.doesNotThrow(() => basicGuard(new URL(u)), u));
  });
  t('date parsing', () => {
    const now = new Date('2026-11-28T00:00:00Z');
    assert.strictEqual(parseDate('March 5, 2024', now).iso, '2024-03-05'); assert.strictEqual(parseDate('5 Sept. 2023', now).iso, '2023-09-05');
    assert.strictEqual(parseDate('2022-07-01T10:00:00Z', now).iso, '2022-07-01'); assert.strictEqual(parseDate('June 2021', now).iso, '2021-06');
    assert.strictEqual(parseDate('2031-01-01', now), null); assert.strictEqual(parseDate('nonsense', now), null);
  });

  site.close(); site2.close();
  console.log(`\n${passed} checks passed${process.exitCode ? ', some FAILED' : ''}`);
})().catch((e) => { console.error(e); process.exit(1); });

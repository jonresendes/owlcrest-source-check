'use strict';
// Turns raw HTML into the pieces the CRAAP checks need. No dependencies.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', copy: '©' };

function decode(s) {
  return String(s == null ? '' : s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, c) => {
    if (c[0] === '#') {
      const n = c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : ' ';
    }
    const k = c.toLowerCase();
    return k in ENT ? ENT[k] : m;
  });
}
const clean = (s) => decode(s).replace(/\s+/g, ' ').trim();
const dropCode = (h) => String(h || '').replace(/<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
const INLINE = /<\/?(?:a|span|em|strong|b|i|u|sup|sub|code|abbr|cite|mark|small|font|q|time|var|kbd|s|del|ins)\b[^>]*>/gi;
const stripTags = (h) => clean(dropCode(h).replace(INLINE, '').replace(/<[^>]+>/g, ' '));
function blockText(h) {
  return decode(dropCode(h).replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote)>|<br\s*\/?>/gi, '\n').replace(INLINE, '').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\r\f]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function attrs(tag) {
  const o = {};
  tag.replace(/([a-z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (m, k, a, b, c) => { o[k.toLowerCase()] = decode(a ?? b ?? c ?? ''); return m; });
  return o;
}

function getMeta(html) {
  const meta = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.name || a.property || a.itemprop || a['http-equiv'] || '').toLowerCase();
    if (!key || a.content == null || a.content === '') continue;
    (meta[key] = meta[key] || []).push(a.content.trim());
  }
  return meta;
}

function getJsonLd(html) {
  const nodes = [];
  const walk = (x, depth) => {
    if (!x || depth > 4) return;
    if (Array.isArray(x)) { x.forEach((y) => walk(y, depth)); return; }
    if (typeof x !== 'object') return;
    if (x['@type']) nodes.push(x);
    if (x['@graph']) walk(x['@graph'], depth + 1);
    if (x.mainEntity) walk(x.mainEntity, depth + 1);
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1].trim()), 0); } catch (e) { /* malformed JSON-LD is common; skip it */ }
  }
  return nodes;
}
const typesOf = (n) => [].concat(n['@type'] || []).map(String);

function getLinks(html, base) {
  const out = [];
  for (const m of dropCode(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = attrs(m[1]);
    if (!a.href) continue;
    let href;
    try { href = new URL(a.href, base); } catch (e) { continue; }
    if (href.protocol === 'mailto:' || href.protocol === 'tel:') { out.push({ href: href.href, text: stripTags(m[2]), rel: a.rel || '', kind: href.protocol.slice(0, -1) }); continue; }
    if (!/^https?:$/.test(href.protocol)) continue;
    href.hash = '';
    out.push({ href: href.href, host: href.hostname.replace(/^www\./, ''), path: href.pathname, text: stripTags(m[2]).slice(0, 120), rel: a.rel || '', kind: 'web' });
  }
  return out;
}

function extract(html, url) {
  html = String(html || '');
  const meta = getMeta(html);
  const jsonld = getJsonLd(html);
  const body = (html.match(/<body\b[\s\S]*<\/body>/i) || [html])[0];
  const page = dropCode(body);
  const articles = [...page.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map((m) => m[0]).sort((a, b) => b.length - a.length);
  let main = articles[0] || (page.match(/<main\b[\s\S]*?<\/main>/i) || [])[0] || page;
  if (stripTags(main).length < 400) main = page;
  const mainTop = main; // keeps <header> so bylines inside the article are still visible
  main = main.replace(/<(nav|header|footer|aside|form|figure|button|select)\b[\s\S]*?<\/\1>/gi, ' ');

  const paragraphs = [...main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => stripTags(m[1])).filter((t) => t.length > 40);
  let text = paragraphs.join('\n');
  if (text.length < 300) text = blockText(main);

  const h1 = stripTags((page.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '');
  const titleTag = stripTags((html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const times = [...page.matchAll(/<time\b([^>]*)>([\s\S]*?)<\/time>/gi)].map((m) => ({ ...attrs(m[1]), text: stripTags(m[2]) }));
  const lang = (attrs((html.match(/<html\b[^>]*>/i) || [''])[0]).lang || '').toLowerCase();

  return {
    url, raw: html, meta, jsonld, page, main, mainTop, paragraphs, text, h1, titleTag, times, lang,
    pageText: blockText(page),
    links: getLinks(page, url),
    mainLinks: getLinks(main, url),
  };
}

module.exports = { extract, decode, clean, stripTags, blockText, attrs, typesOf };

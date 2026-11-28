'use strict';
// The CRAAP checks. Each question from the handout becomes one criterion with a flag,
// a plain-language summary, the evidence found, and what the student should do next.
//
// Flags: strong | adequate | weak | missing | judge
//   judge = software cannot decide this one; the student must.

const { clean, stripTags, typesOf } = require('./extract');

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DATE_TEXT = `(?:${MONTH_RE}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_RE},?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2}|${MONTH_RE}\\s+\\d{4})`;
const monthNum = (s) => MONTHS.findIndex((m) => m.startsWith(s.toLowerCase().replace('.', '').slice(0, 3))) + 1;

function parseDate(str, now = new Date()) {
  if (!str) return null;
  const s = String(str).trim();
  let y, m = null, d = null, x;
  if ((x = s.match(/\b(\d{4})-(\d{2})(?:-(\d{2}))?/)) || (x = s.match(/\b(\d{4})\/(\d{1,2})\/(\d{1,2})\b/))) { y = +x[1]; m = +x[2]; d = x[3] ? +x[3] : null; }
  else if ((x = s.match(new RegExp(`${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, 'i')))) { m = monthNum(x[1]); d = +x[2]; y = +x[3]; }
  else if ((x = s.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE},?\\s+(\\d{4})`, 'i')))) { d = +x[1]; m = monthNum(x[2]); y = +x[3]; }
  else if ((x = s.match(new RegExp(`${MONTH_RE}\\s+(\\d{4})`, 'i')))) { m = monthNum(x[1]); y = +x[2]; }
  else if ((x = s.match(/^(\d{4})$/))) { y = +x[1]; }
  else return null;
  if (!(y >= 1990 && y <= now.getFullYear() + 1) || (m != null && !(m >= 1 && m <= 12)) || (d != null && !(d >= 1 && d <= 31))) return null;
  const t = Date.UTC(y, (m || 1) - 1, d || 1);
  if (t > now.getTime() + 2 * 864e5) return null; // a date in the future is not a publication date
  return { y, m, d, iso: [y, m && String(m).padStart(2, '0'), m && d && String(d).padStart(2, '0')].filter(Boolean).join('-'), t };
}
const showDate = (dt) => !dt ? '' : dt.m ? `${dt.d ? dt.d + ' ' : ''}${MONTHS[dt.m - 1][0].toUpperCase()}${MONTHS[dt.m - 1].slice(1)} ${dt.y}` : String(dt.y);

const first = (meta, ...keys) => { for (const k of keys) if (meta[k] && meta[k][0]) return meta[k][0]; return ''; };
const sentences = (t) => String(t || '').replace(/([.!?]["”’)]?)\s+(?=[A-Z0-9"“‘(])/g, '$1\n').split(/\n+/).map((s) => s.trim()).filter(Boolean);
const words = (t) => String(t || '').match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*/g) || [];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const count = (t, re) => (t.match(re) || []).length;
const quote = (s, n = 180) => { s = clean(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const per1000 = (n, wc) => wc ? (n * 1000) / wc : 0;

function syllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) || []).length);
}
function readingGrade(text) {
  const ws = words(text), ss = sentences(text).filter((s) => words(s).length > 2);
  if (ws.length < 100 || !ss.length) return null;
  const syl = ws.reduce((n, w) => n + syllables(w), 0);
  return Math.round((0.39 * (ws.length / ss.length) + 11.8 * (syl / ws.length) - 15.59) * 10) / 10;
}

// ---------- who wrote it, who published it, when ----------
const NOT_A_NAME = /\d|@|https?:|[|<>{}]|\b(staff|admin|administrator|editor|editors|team|contributor|guest|webmaster|user|anonymous|unknown)\b/i;
function tidyNames(raw, source) {
  const out = [];
  String(raw || '').replace(/^\s*(written\s+)?by[:\s]+/i, '').split(/\s+and\s+|\s*&\s*|\s*;\s*|\s*\|\s*|,\s*(?=[A-Z][\w.'’-]+\s+[A-Z])/).forEach((n) => {
    n = clean(n).replace(/,\s*(ph\.?d\.?|m\.?d\.?|m\.?sc\.?|m\.?a\.?|b\.?sc\.?|r\.?n\.?|esq\.?).*$/i, '').replace(/[,.;:\s]+$/, '');
    if (n.length >= 3 && n.length <= 60 && n.split(' ').length <= 5 && /[A-Za-z]/.test(n)) out.push({ name: n, source });
  });
  return out;
}
function findAuthors(page) {
  const found = [];
  const add = (raw, source, isOrgOk) => tidyNames(raw, source).forEach((a) => { if (isOrgOk || !NOT_A_NAME.test(a.name)) found.push(a); });
  (page.meta.citation_author || []).forEach((a) => add(a.includes(',') ? a.split(',').reverse().join(' ') : a, 'scholarly metadata'));
  for (const n of page.jsonld) {
    if (!/Article|Posting|Report|WebPage|Book|Review/i.test(typesOf(n).join(' '))) continue;
    [].concat(n.author || n.creator || []).forEach((a) => {
      const name = typeof a === 'string' ? a : a && a.name;
      if (name) found.push(...tidyNames(name, 'page data').map((x) => ({ ...x, org: a && typesOf(a).includes('Organization'), jobTitle: a && a.jobTitle, affiliation: a && a.affiliation && (a.affiliation.name || a.affiliation), bio: a && a.description, link: a && a.url })));
    });
  }
  ['author', 'dc.creator', 'dcterms.creator', 'parsely-author', 'sailthru.author', 'article:author', 'byl'].forEach((k) => (page.meta[k] || []).forEach((v) => add(v, 'page data')));
  for (const m of page.page.matchAll(/<(?:a|span|div|p|address|li)\b[^>]*(?:class|rel|itemprop)\s*=\s*["'][^"']*\b(?:byline|author-name|author_name|authorname|article-author|post-author|author)\b[^"']*["'][^>]*>([\s\S]{0,400}?)<\/(?:a|span|div|p|address|li)>/gi)) {
    const t = stripTags(m[1]);
    if (t && t.length < 90) add(t.replace(/\b(published|posted|updated)\b.*$/i, ''), 'byline on the page');
    if (found.length > 8) break;
  }
  if (!found.length) {
    const top = stripTags(page.mainTop).slice(0, 1800);
    const m = top.match(/\b[Bb]y\s+([A-Z][A-Za-z.'’-]+(?:\s+(?:[A-Z][A-Za-z.'’-]+|de|van|von|la|bin)){1,3})(?=\s*(?:[,|·•—–-]|\s[A-Z][a-z]+\s+\d|$|\.|\s+(?:Published|Updated|Posted|is|was)))/);
    if (m) add(m[1], 'text near the top of the page');
  }
  const seen = new Set();
  return found.filter((a) => { const k = a.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
}

function siteInfo(page, url) {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, '');
  let publisher = '';
  for (const n of page.jsonld) { const p = n.publisher; if (p) { publisher = typeof p === 'string' ? p : p.name || ''; if (publisher) break; } }
  const org = page.jsonld.find((n) => /Organization|NewsMediaOrganization|Corporation/.test(typesOf(n).join(' ')));
  const siteNode = page.jsonld.find((n) => typesOf(n).includes('WebSite'));
  const siteName = clean(first(page.meta, 'og:site_name', 'application-name', 'citation_journal_title') || (siteNode && siteNode.name) || publisher || (org && org.name) || '');
  let title = clean(first(page.meta, 'citation_title', 'og:title', 'twitter:title', 'dc.title'));
  if (!title) { const art = page.jsonld.find((n) => n.headline); title = clean((art && art.headline) || page.h1 || page.titleTag); }
  const tParts = page.titleTag.split(/\s+[|–—-]\s+/);
  const guessSite = siteName || (tParts.length > 1 ? clean(tParts.pop()).slice(0, 60) : '');
  if (guessSite) title = title.replace(new RegExp('\\s+[|–—-]\\s+' + esc(guessSite) + '\\s*$', 'i'), '');
  return { host, tld: host.split('.').slice(-1)[0], https: u.protocol === 'https:', siteName: siteName || '', siteGuess: guessSite, publisher: clean(publisher), title, description: clean(first(page.meta, 'description', 'og:description')) };
}

function findDates(page, headers, now) {
  const pick = (cands) => { for (const [v, src] of cands) { const d = parseDate(v, now); if (d) return { ...d, source: src }; } return null; };
  const ld = (k) => { for (const n of page.jsonld) if (n[k]) return String(n[k]); return ''; };
  const timeTag = (re) => { const t = page.times.find((x) => re.test((x.itemprop || '') + ' ' + (x.class || '') + ' ' + (x.pubdate != null ? 'pubdate' : ''))); return t ? t.datetime || t.text : ''; };
  const top = stripTags(page.mainTop).slice(0, 2500) + ' ' + page.pageText.slice(-1500);
  const near = (label) => { const m = top.match(new RegExp(`\\b(?:${label})\\b\\s*(?:on|at|:|-)?\\s*(${DATE_TEXT})`, 'i')); return m ? m[1] : ''; };
  const m = page.meta;
  const published = pick([
    [first(m, 'article:published_time', 'og:article:published_time'), 'page data'], [ld('datePublished'), 'page data'],
    [first(m, 'citation_publication_date', 'citation_date', 'citation_online_date'), 'scholarly metadata'],
    [first(m, 'date', 'dc.date', 'dc.date.issued', 'dcterms.issued', 'dcterms.created', 'pubdate', 'publish-date', 'publishdate', 'parsely-pub-date', 'sailthru.date', 'datepublished'), 'page data'],
    [timeTag(/datepublished|pubdate|publish|posted|entry-date/i), 'date shown on the page'],
    [near('published|posted|first published|date published|originally published'), 'date shown on the page'],
    [page.times[0] ? page.times[0].datetime || page.times[0].text : '', 'first date shown on the page'],
  ]);
  const modified = pick([
    [first(m, 'article:modified_time', 'og:updated_time'), 'page data'], [ld('dateModified'), 'page data'],
    [first(m, 'last-modified', 'revised', 'dcterms.modified', 'dc.date.modified', 'datemodified'), 'page data'],
    [timeTag(/datemodified|updated|modified/i), 'date shown on the page'],
    [near('updated|last updated|last modified|last reviewed|reviewed|revised|date modified|last edited'), 'date shown on the page'],
  ]);
  const header = headers && headers.get && parseHttpDate(headers.get('last-modified'), now);
  return { published, modified, serverModified: header ? { ...header, source: 'web server' } : null };
}
function parseHttpDate(v, now) { if (!v) return null; const t = Date.parse(v); if (!Number.isFinite(t)) return null; const d = new Date(t); return parseDate(d.toISOString().slice(0, 10), now); }

// ---------- word lists ----------
const STOP = new Set('a an and are as at be been but by can could did do does for from had has have how i if in into is it its may might more most must my of on or our should so some such than that the their them then there these they this those to was we were what when where which who whom why will with would you your about after all also any because before between both during each few many much not only other over same through under until up very while effects effect impact affect cause causes'.split(' '));
const stem = (w) => { w = w.toLowerCase(); for (const [suf, rep] of [['ies', 'y'], ['ing', ''], ['ed', ''], ['es', ''], ['s', '']]) if (w.endsWith(suf) && w.length - suf.length + rep.length >= 4) return w.slice(0, -suf.length) + rep; return w; };
const LOADED = ['shocking', 'outrageous', 'outrage', 'disgusting', 'disgrace', 'evil', 'corrupt', 'liars?', 'hoax', 'scam', 'insane', 'insanity', 'idiots?', 'idiotic', 'stupid', 'morons?', 'pathetic', 'so-called', 'radicals?', 'extremists?', 'brainwash\\w*', 'sheeple', 'miracle', 'unbelievable', 'jaw-dropping', 'mind-blowing', 'exposed', "they don[’']t want you to know", 'wake up', 'mainstream media', 'cover-?up', 'the truth about', 'what they[’\']re hiding', 'destroy(?:s|ed|ing)?', 'slams?', 'blasts?', 'disaster', 'catastroph\\w+', 'terrifying', 'horrifying', 'nightmare', 'traitors?', 'tyranny', 'crooked', 'fake news', 'big pharma', 'elites?', 'secret(?:ly)? (?:plan|agenda)'];
const ABSOLUTE = ['everyone knows', 'no one can deny', 'undeniabl[ey]', 'without (?:a )?doubt', 'proven fact', '100% (?:safe|proven|effective|true)', 'guaranteed', 'the only (?:way|answer|solution)', 'always', 'never', 'obviously', 'clearly'];
const OPINION = ['i think', 'i believe', 'i feel', 'in my opinion', 'in my view', 'my view', 'it seems to me', 'i would argue', 'personally', 'we believe', 'we must', 'we should', 'should not', 'ought to', 'must not'];
const SELL = ['buy now', 'add to (?:cart|basket|bag)', 'shop now', 'order (?:now|today)', 'free shipping', 'discount', 'coupon', 'promo code', 'limited[- ]time', 'money[- ]back', 'checkout', 'our products?', 'pricing', 'free trial', 'sign up today', 'special offer', 'best price', 'in stock', 'affiliate (?:link|commission)s?'];
const PERSUADE = ['donate', 'sign (?:the|our) petition', 'join (?:us|the (?:fight|movement))', 'take action', 'tell your (?:mp|representative|senator)', 'support our', 'stand with', 'vote for', 'vote against', 'campaign', 'advocacy', 'we demand'];
const TEACH = ['lesson', 'tutorial', 'how to', 'step \\d', 'learn(?:ing)? (?:about|how)', 'students?', 'for example', 'definition', 'study guide', 'overview', 'explained', 'glossary', 'in this (?:article|guide|lesson)'];
const ENTERTAIN = ['quiz', 'funny', 'hilarious', 'lol', 'memes?', 'celebrit(?:y|ies)', 'gossip', 'you won[’\']t believe', 'top \\d+', 'fan theor(?:y|ies)', 'satire', 'parody'];
const ATTRIB = /\b(according to|a (?:\d{4} )?study (?:published|by|from|in)|researchers? (?:at|from|found)|data from|reported by|survey (?:by|of)|statistics canada|published in|cited in|as cited|et al\.)/gi;
const CRED = /\b(ph\.?\s?d\.?|m\.d\.|professor|prof\.|dr\.|researcher|scientist|historian|journalist|reporter|correspondent|senior (?:editor|writer)|staff writer|lecturer|physician|nurse|engineer|economist|author of|m\.?sc\.?|b\.?sc\.?|registered|certified|university|institute|college|fellow|teaches|taught|degree in|years of experience|has (?:written|covered|reported))\b/i;
const REVIEW = /\b(peer[- ]reviewed|refereed|fact[- ]checked|medically reviewed|reviewed by|edited by|editorial (?:policy|standards|guidelines|process|board)|corrections? policy|code of ethics|journalistic standards|ethics policy|verified by)\b/i;
const MISSPELT = ['recieve', 'definately', 'seperate', 'occured', 'untill', 'wich', 'teh', 'alot', 'goverment', 'enviroment', 'beleive', 'accomodate', 'acheive', 'arguement', 'begining', 'calender', 'concious', 'dissapoint', 'existance', 'foriegn', 'grammer', 'happend', 'independant', 'knowlege', 'neccessary', 'noticable', 'occassion', 'persue', 'posession', 'publically', 'realy', 'refered', 'religous', 'succesful', 'suprise', 'tommorow', 'truely', 'wierd', 'writting', 'thier', 'loose weight', 'could of', 'should of', 'would of', 'your welcome'];
const AD_HOSTS = /doubleclick\.net|googlesyndication\.com|adservice\.google|taboola\.com|outbrain\.com|amazon-adsystem\.com|adnxs\.com|criteo\.|media\.net|revcontent\.com|mgid\.com/gi;
const SOCIAL = /(^|\.)(facebook|twitter|x|instagram|pinterest|linkedin|whatsapp|reddit|tiktok|youtube|t|threads|bsky|telegram)\.(com|net|me|app)$/i;
const SELF_PUB = /(^|\.)(blogspot\.com|wordpress\.com|substack\.com|medium\.com|wixsite\.com|weebly\.com|tumblr\.com|squarespace\.com|sites\.google\.com|github\.io|quora\.com|reddit\.com|fandom\.com)$/i;

const hits = (text, list) => { const found = {}; let n = 0; for (const w of list) { const re = new RegExp(`(^|[^A-Za-z])(${w})(?![A-Za-z])`, 'gi'); let m, c = 0, firstHit = ''; while ((m = re.exec(text))) { c++; firstHit = firstHit || m[2]; re.lastIndex = m.index + m[0].length - 0; if (m[0].length === 0) re.lastIndex++; } if (c) { found[firstHit.toLowerCase()] = c; n += c; } } return { n, found }; };
const topHits = (found, k = 6) => Object.entries(found).sort((a, b) => b[1] - a[1]).slice(0, k).map(([w, c]) => [w.replace(/\bi\b/g, 'I'), c]).map(([w, c]) => (c > 1 ? `“${w}” ×${c}` : `“${w}”`)).join(', ');

// ---------- the evaluation ----------
function evaluate(ctx) {
  const { page, url, question = '', need = 'medium', linkResults = null, headers = null, pasted = false } = ctx;
  const now = ctx.now || new Date();
  const extras = ctx.extras || {};
  const text = page.text, lower = text.toLowerCase();
  const wc = words(text).length;
  const thin = wc < 120;
  const site = siteInfo(page, url);
  const authors = findAuthors(page);
  const dates = pasted ? { published: null, modified: null, serverModified: null } : findDates(page, headers, now);
  const grade = readingGrade(text);
  const limits = [];
  const C = [];
  const add = (id, letter, q, flag, summary, evidence, next, ask) => C.push({ id, letter, q, flag, summary, evidence: (evidence || []).filter(Boolean), next: next || '', ask: ask || '' });
  const thinNote = 'Only a small amount of text could be read from this page, so this check is not reliable. The page may load its content with scripts. Try the “paste the text” option.';
  if (thin) limits.push(thinNote);
  if (pasted) limits.push('You pasted the text yourself, so the app could not check dates, links, the About page or contact details. Fill those in from the page.');

  // ===== CURRENCY =====
  const bestDate = dates.modified || dates.published;
  if (dates.published) add('C1', 'C', 'When was the information published or posted?', 'strong', `Published ${showDate(dates.published)}.`, [`Found in: ${dates.published.source}.`], 'Check that this matches the date you can see on the page.');
  else add('C1', 'C', 'When was the information published or posted?', 'missing', 'No publication date was found.', [dates.serverModified ? `The web server says the file last changed ${showDate(dates.serverModified)}, but that is not a reliable publication date.` : '', pasted ? 'Dates cannot be read from pasted text.' : 'Looked in the page data, date tags and text near the title.'], 'Look for a date near the title or at the bottom of the page. A source with no date is hard to trust for topics that change.');

  if (dates.modified) add('C2', 'C', 'Has the information been revised or updated?', 'strong', `Updated ${showDate(dates.modified)}.`, [`Found in: ${dates.modified.source}.`, dates.published && dates.modified.t - dates.published.t > 30 * 864e5 ? 'It was revised after it was first published, which suggests someone maintains it.' : ''], '');
  else add('C2', 'C', 'Has the information been revised or updated?', dates.published ? 'adequate' : 'missing', dates.published ? 'No update date is shown. It may never have been revised.' : 'No update date is shown.', [dates.serverModified ? `Web server “last modified”: ${showDate(dates.serverModified)} (weak evidence; it can change for technical reasons).` : ''], 'An article that was never updated is fine for many topics. For fast-changing topics, look for a newer source too.');

  const NEED = { fast: { label: 'changes quickly', ok: 2, max: 5 }, medium: { label: 'changes slowly', ok: 6, max: 12 }, timeless: { label: 'does not go out of date', ok: 100, max: 200 } }[need] || { label: 'changes slowly', ok: 6, max: 12 };
  if (need === 'timeless') add('C3', 'C', 'Does the topic require current information, or will older sources work as well?', 'adequate', 'You said your topic does not go out of date, so the age of this source matters less.', [bestDate ? `This source is from ${bestDate.y}.` : 'No date was found.'], 'Even for history or literature, newer scholarship can correct older ideas. Compare with one recent source.');
  else if (!bestDate) add('C3', 'C', 'Does the topic require current information, or will older sources work as well?', 'judge', `You said your topic ${NEED.label}, but this source has no date to compare.`, [], 'Find a date on the page, or use a dated source for the same facts.', 'Is this source current enough for your topic? How do you know?');
  else {
    const age = Math.max(0, (now.getTime() - bestDate.t) / (365.25 * 864e5));
    const yrs = age < 1 ? 'less than a year old' : `about ${Math.round(age)} year${Math.round(age) === 1 ? '' : 's'} old`;
    add('C3', 'C', 'Does the topic require current information, or will older sources work as well?', age <= NEED.ok ? 'strong' : age <= NEED.max ? 'adequate' : 'weak', `This source is ${yrs}. You said your topic ${NEED.label}.`, [`Most recent date found: ${showDate(bestDate)}.`], age <= NEED.ok ? '' : 'Look for a more recent source to confirm that the facts have not changed.');
  }

  if (pasted || !linkResults) add('C4', 'C', 'Are the links functional?', 'missing', 'Links were not checked.', [pasted ? 'Links cannot be checked from pasted text.' : ''], 'Click two or three links on the page yourself. Broken links suggest a page nobody maintains.');
  else if (!linkResults.length) add('C4', 'C', 'Are the links functional?', 'missing', 'No links were found in the article to check.', [], 'A page with no links gives you nowhere to verify its facts.');
  else {
    const ok = linkResults.filter((l) => l.state === 'ok').length, broken = linkResults.filter((l) => l.state === 'broken'), unk = linkResults.length - ok - broken.length;
    const tested = ok + broken.length, rate = tested ? ok / tested : 1;
    add('C4', 'C', 'Are the links functional?', !tested ? 'judge' : rate >= 0.9 ? 'strong' : rate >= 0.7 || broken.length < 2 ? 'adequate' : 'weak', tested ? `${ok} of ${tested} links tested are working.` : 'The linked sites would not let an automated tool check them.',
      [broken.length ? `Broken: ${broken.slice(0, 3).map((l) => l.href).join(' , ')}` : '', unk ? `${unk} link${unk === 1 ? '' : 's'} could not be tested (the site blocked the check or was slow).` : '', `A sample of ${linkResults.length} links was tested, not every link.`],
      rate < 0.9 ? 'Broken links can mean the page is out of date or poorly maintained.' : '', !tested ? 'Click two or three links yourself. Do they work?' : '');
  }

  // ===== RELEVANCE =====
  const kws = [...new Set(words(question).map((w) => w.toLowerCase()).filter((w) => w.length >= 3 && !STOP.has(w)).map(stem))].slice(0, 12);
  if (!kws.length) add('R1', 'R', 'Does the information relate to your topic or answer your question?', 'judge', 'You did not enter a research question, so relevance could not be estimated.', [], 'Add your research question and analyse again for a keyword match.', 'How does this source help answer your research question?');
  else if (thin) add('R1', 'R', 'Does the information relate to your topic or answer your question?', 'judge', thinNote, [], '', 'How does this source help answer your research question?');
  else {
    const titleL = (site.title + ' ' + site.description).toLowerCase();
    const rows = kws.map((k) => ({ k, n: count(lower, new RegExp(`(?:^|[^a-z])${esc(k)}[a-z]*`, 'g')), t: titleL.includes(k) }));
    const cover = rows.filter((r) => r.n > 0).length / rows.length, total = rows.reduce((n, r) => n + r.n, 0), inTitle = rows.some((r) => r.t);
    add('R1', 'R', 'Does the information relate to your topic or answer your question?', cover >= 0.7 && (inTitle || per1000(total, wc) >= 8) ? 'strong' : cover >= 0.4 ? 'adequate' : 'weak',
      `${rows.filter((r) => r.n > 0).length} of ${rows.length} key words from your question appear in this source.`,
      [`Found: ${rows.filter((r) => r.n).map((r) => `${r.k}… ×${r.n}`).join(', ') || 'none'}.`, rows.some((r) => !r.n) ? `Not found: ${rows.filter((r) => !r.n).map((r) => r.k + '…').join(', ')}.` : '', inTitle ? 'At least one key word is in the title or description.' : 'None of your key words are in the title.', 'This is a word match only. A source can use your words without answering your question.'],
      'Skim the headings and first paragraph. Does it actually answer your question, or only mention the topic?', 'How does this source help answer your research question?');
  }

  const scholarly = !!(page.meta.citation_title || page.meta.citation_doi || page.meta.citation_journal_title || /\bdoi\.org\/10\.|\babstract\b[\s\S]{0,400}\bkeywords\b/i.test(page.pageText.slice(0, 6000)));
  const audience = scholarly ? 'researchers and post-secondary students' : grade == null ? 'unclear' : grade < 7 ? 'younger students or a very general audience' : grade <= 12.5 ? 'the general public and secondary students' : grade <= 16 ? 'adults with some background in the topic' : 'specialists';
  add('R2', 'R', 'Who is the intended audience?', 'judge', `Best guess: written for ${audience}.`, [grade != null ? `Reading level is about Grade ${grade > 16 ? '16+' : Math.max(1, Math.round(grade))}.` : 'Not enough text to estimate a reading level.', scholarly ? 'The page has scholarly article data (journal, DOI or abstract).' : '', site.description ? `The page describes itself as: “${quote(site.description, 160)}”` : ''], 'Check the About page or the menu. Who does the site say it is for?', 'Who do you think this was written for? Are you part of that audience?');

  if (grade == null) add('R3', 'R', 'Is the information at an appropriate level (not too low or too advanced)?', thin ? 'missing' : 'judge', thin ? thinNote : 'Not enough full sentences to estimate a reading level.', [], '', 'Is this at the right level for a Grade 9–12 research paper?');
  else {
    const g = Math.round(grade);
    const flag = grade >= 8 && grade <= 13.5 ? 'strong' : (grade >= 6 && grade < 8) || (grade > 13.5 && grade <= 16.5) ? 'adequate' : 'weak';
    add('R3', 'R', 'Is the information at an appropriate level (not too low or too advanced)?', flag, grade < 8 ? `Reading level is about Grade ${Math.max(1, g)}. It may be too basic for a high school paper.` : grade > 13.5 ? `Reading level is about Grade ${g > 16 ? '16+' : g}. It may be hard to use accurately.` : `Reading level is about Grade ${g}, a good fit for Grades 9–12.`,
      [`${wc.toLocaleString('en-CA')} words read.`, 'Reading level is estimated from sentence and word length (Flesch–Kincaid). It does not measure how deep the ideas are.'],
      grade < 8 ? 'Use it to get started, then find a more detailed source.' : grade > 13.5 ? 'If you can explain the main point in your own words, you can use it. If not, find a clearer source.' : '');
  }
  add('R4', 'R', 'Have you looked at a variety of sources before determining this is the one you will use?', 'judge', 'Only you can answer this one.', ['The app counts the sources you have evaluated in this project and shows the total on the report.'], 'Aim to compare at least three sources, from different publishers, before you choose.', 'Which other sources have you compared this one with?');
  add('R5', 'R', 'Would you be comfortable citing this source in your research paper?', 'judge', 'Decide after you have read the rest of this report.', [], 'Imagine your teacher asking, “Why did you trust this source?” Your answer goes here.', 'Would you be comfortable citing this? Why or why not?');

  // ===== AUTHORITY =====
  const people = authors.filter((a) => !a.org), orgAuthor = authors.find((a) => a.org);
  const pubName = site.publisher || site.siteName;
  if (people.length || orgAuthor) add('A1', 'A', 'Who is the author, publisher, source, or sponsor of the information?', pubName ? 'strong' : 'adequate', `Author: ${authors.map((a) => a.name).slice(0, 4).join(', ')}${authors.length > 4 ? ' and others' : ''}.${pubName ? ` Publisher: ${pubName}.` : ''}`, [`Author found in: ${authors[0].source}.`, pubName ? '' : 'No publisher or site name was found in the page data.'], 'Check the name against the byline on the page, then look the author up outside this site.');
  else if (pubName) add('A1', 'A', 'Who is the author, publisher, source, or sponsor of the information?', 'adequate', `No individual author was found. Publisher: ${pubName}.`, ['Many organisations publish without naming a writer. Then the organisation is responsible for the content.'], 'Look for a byline near the title. If there is none, evaluate the organisation instead.');
  else add('A1', 'A', 'Who is the author, publisher, source, or sponsor of the information?', 'missing', 'No author or publisher was found.', [pasted ? 'These cannot be read from pasted text.' : 'Looked in the page data, bylines and text near the title.'], 'If you cannot tell who is responsible for the information, that is a serious weakness.');

  // credentials
  const credEvidence = [];
  authors.forEach((a) => { if (a.jobTitle) credEvidence.push(`${a.name}: ${clean(String(a.jobTitle))}${a.affiliation ? ', ' + clean(String(a.affiliation)) : ''} (from page data).`); if (a.bio) credEvidence.push(`Bio: “${quote(a.bio, 200)}”`); });
  const bioPools = [page.pageText, extras.author && extras.author.page.text].filter(Boolean);
  for (const a of people.slice(0, 3)) {
    const last = a.name.split(' ').pop();
    for (const pool of bioPools) {
      const s = sentences(pool).find((x) => x.length < 400 && new RegExp(`\\b${esc(last)}\\b`).test(x) && CRED.test(x));
      if (s) { credEvidence.push(`“${quote(s, 220)}”`); break; }
    }
  }
  const aboutText = extras.about ? extras.about.page.text : '';
  const aboutLine = aboutText ? sentences(aboutText).find((s) => s.length > 50 && s.length < 400 && /\b(mission|founded|established|non-?profit|we are|our (?:goal|purpose|team)|is an?|funded by|owned by|charity|independent)\b/i.test(s)) : '';
  if (credEvidence.length) add('A2', 'A', 'What are the author’s credentials or organisational affiliations?', 'adequate', 'Some information about the author’s background was found.', [...new Set(credEvidence)].slice(0, 3).concat(['This is what the site says about its own author. It has not been verified.']), 'Search the author’s name to confirm this from a source the author does not control.');
  else if (!people.length && aboutLine) add('A2', 'A', 'What are the author’s credentials or organisational affiliations?', 'adequate', 'No individual author, but the organisation describes itself.', [`From the About page: “${quote(aboutLine, 220)}”`, 'This is the organisation describing itself. Check what others say about it.'], 'Search the organisation’s name with the word “Wikipedia” or “funding”.');
  else add('A2', 'A', 'What are the author’s credentials or organisational affiliations?', 'missing', people.length ? 'No credentials or affiliations were found for the author.' : 'No credentials or affiliations were found.', [extras.author ? 'An author page was read, but it did not mention qualifications.' : people.length ? 'No author bio was found on the page.' : ''], 'Search the author or organisation by name. If you cannot find out who they are, treat the source with caution.');

  add('A3', 'A', 'Is the author qualified to write on the topic?', 'judge', 'Software cannot judge this. Use what you find outside the site.', [credEvidence.length ? 'Compare the background above with the topic of the article.' : 'No background information was found on the site itself.'], 'A doctor is an authority on medicine, not automatically on economics. Does this author’s expertise match this topic?', 'Is the author or organisation qualified on this topic? What did you find when you searched for them?');

  const allText = [page.pageText, extras.contact && extras.contact.page.pageText, aboutText].filter(Boolean).join('\n');
  const emails = [...new Set((allText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).concat(page.links.filter((l) => l.kind === 'mailto').map((l) => decodeURIComponent(l.href.replace(/^mailto:/, '').split('?')[0]))))].filter((e) => !/\.(png|jpg|gif|webp)$/i.test(e)).slice(0, 2);
  const phone = (allText.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/) || [])[0] || (page.links.find((l) => l.kind === 'tel') ? 'phone link' : '');
  const postal = /\b[A-Z]\d[A-Z]\s?\d[A-Z]\d\b|\b(?:P\.?O\.? Box|Suite|Street|St\.|Avenue|Ave\.|Road|Rd\.|Boulevard|Blvd\.)\b[^.\n]{0,60}\b\d{5}\b/.test(allText);
  const contactLink = page.links.find((l) => l.kind === 'web' && /contact/i.test(l.text + ' ' + l.path));
  const nContact = [emails.length, phone, postal, contactLink].filter(Boolean).length;
  add('A4', 'A', 'Is there contact information such as a publisher or email address?', pasted ? 'missing' : nContact >= 2 ? 'strong' : nContact === 1 ? 'adequate' : 'missing', pasted ? 'Contact details cannot be checked from pasted text.' : nContact ? 'Contact information was found.' : 'No contact information was found.',
    [emails.length ? `Email: ${emails.join(', ')}` : '', phone ? `Phone: ${phone}` : '', postal ? 'A mailing address appears on the site.' : '', contactLink ? `Contact page: ${contactLink.href}` : ''], nContact ? '' : 'Look in the footer for “Contact” or “About”. Trustworthy publishers want to be reachable.');

  const tldNote = /\.(gov|gc\.ca|gov\.[a-z]{2}|mil)$/.test('.' + site.host) || /(^|\.)canada\.ca$/.test(site.host) ? ['strong', 'This is a government address. Only governments can register it.']
    : /\.(edu|ac\.[a-z]{2}|edu\.[a-z]{2})$/.test('.' + site.host) ? ['strong', 'This is a college or university address. Note that students and staff can post personal pages on these sites too.']
    : /^[\d.]+$|:/.test(site.host) ? ['weak', 'This address is a number, not a name. Real publishers almost always use a named address.']
    : SELF_PUB.test(site.host) ? ['weak', 'This is a platform where anyone can publish without an editor.']
    : site.tld === 'org' ? ['adequate', '.org is open to anyone. It does not mean non-profit or neutral.']
    : ['com', 'net', 'co', 'io', 'biz', 'info'].includes(site.tld) ? ['adequate', `.${site.tld} is open to anyone, including businesses, news outlets and individuals. It tells you very little by itself.`]
    : ['adequate', `.${site.tld} addresses are usually open to anyone in that country or group.`];
  add('A5', 'A', 'Does the URL reveal anything about the author or the source?', tldNote[0], tldNote[1], [`Address: ${site.host}`, site.https ? 'The connection is secure (https). That protects your browsing; it says nothing about accuracy.' : 'The page does not use a secure connection (https), which is unusual for a maintained site.'], 'A web address is a clue, not proof. Fake sites can use .org, and excellent sources use .com.');

  // ===== ACCURACY =====
  const ext = page.mainLinks.filter((l) => l.kind === 'web' && l.host !== site.host && !l.host.endsWith('.' + site.host) && !SOCIAL.test(l.host));
  const extHosts = [...new Set(ext.map((l) => l.host))];
  const refHeading = /<h[1-6][^>]*>\s*(?:<[^>]+>\s*)*(references|sources|works cited|bibliography|citations|footnotes|endnotes|notes|further reading|sources and references)\b/i.test(page.page);
  const numCites = count(text, /\[\d{1,3}\]/g), parenCites = count(text, /\([A-Z][A-Za-z’'-]+(?:\s(?:et al\.|and|&)\s?[A-Za-z’'-]*)?,?\s(?:19|20)\d{2}[a-z]?\)/g), attrib = count(text, ATTRIB);
  const quotes = count(text, /[“"][^”"]{25,300}[”"]/g), stats = count(text, /\b\d+(?:\.\d+)?\s?(?:%|per ?cent|percent|million|billion)\b/gi);
  const citeScore = (refHeading ? 3 : 0) + Math.min(3, extHosts.length / 2) + Math.min(2, (numCites + parenCites) / 3) + Math.min(2, attrib / 2);
  if (thin) add('Ac1', 'Ac', 'Where does the information come from?', 'missing', thinNote);
  else add('Ac1', 'Ac', 'Where does the information come from?', citeScore >= 4 ? 'strong' : citeScore >= 1.5 ? 'adequate' : pasted && attrib === 0 ? 'missing' : 'weak', citeScore >= 4 ? 'The source shows where its information comes from.' : citeScore >= 1.5 ? 'The source names some of its sources.' : 'The source does not show where its information comes from.',
    [refHeading ? 'It has a references or sources section.' : 'No references or sources section was found.', pasted ? '' : extHosts.length ? `It links to ${extHosts.length} outside site${extHosts.length === 1 ? '' : 's'}: ${extHosts.slice(0, 5).join(', ')}${extHosts.length > 5 ? '…' : ''}` : 'It does not link to any outside sites in the article.', numCites + parenCites ? `${numCites + parenCites} in-text citation${numCites + parenCites === 1 ? '' : 's'} found.` : '', attrib ? `${attrib} phrase${attrib === 1 ? '' : 's'} crediting a source (such as “according to”).` : ''],
    citeScore >= 4 ? 'Open one of its sources. Does it really say what this page claims?' : 'When a page does not name its sources, you have to verify its facts somewhere else before using them.');

  if (thin) add('Ac2', 'Ac', 'Is the information supported by evidence?', 'missing', thinNote);
  else {
    const evScore = Math.min(3, per1000(stats, wc)) + Math.min(2, per1000(quotes, wc)) + Math.min(3, citeScore / 2);
    add('Ac2', 'Ac', 'Is the information supported by evidence?', evScore >= 4 ? 'strong' : evScore >= 1.5 ? 'adequate' : 'weak', evScore >= 4 ? 'Claims come with numbers, quotations and named sources.' : evScore >= 1.5 ? 'Some claims are backed by evidence.' : 'Few claims are backed by evidence you can check.',
      [`${stats} statistic${stats === 1 ? '' : 's'}, ${quotes} quotation${quotes === 1 ? '' : 's'} and ${attrib} source credit${attrib === 1 ? '' : 's'} in ${wc.toLocaleString('en-CA')} words.`, 'The app counts evidence. It cannot tell whether the evidence is true or fairly used.'],
      'Pick the claim you most want to use. Is there evidence right beside it?');
  }

  const reviewPools = [page.pageText, extras.editorial && extras.editorial.page.text, aboutText].filter(Boolean).join('\n');
  const reviewHit = reviewPools.match(REVIEW);
  const policyLink = page.links.find((l) => l.kind === 'web' && /editorial|standards|corrections|ethics|fact.?check|peer.?review|review.?process/i.test(l.text + ' ' + l.path));
  if (scholarly) add('Ac3', 'Ac', 'Has the information been reviewed or refereed?', 'strong', 'This looks like a scholarly article, which is normally reviewed before publication.', [first(page.meta, 'citation_journal_title') ? `Journal: ${first(page.meta, 'citation_journal_title')}` : '', first(page.meta, 'citation_doi') ? `DOI: ${first(page.meta, 'citation_doi')}` : '', 'Not every journal reviews carefully. Check the journal’s name if you do not recognise it.'], '');
  else if (reviewHit || policyLink) add('Ac3', 'Ac', 'Has the information been reviewed or refereed?', 'adequate', 'The site says its content is reviewed or follows editorial standards.', [reviewHit ? `Found the phrase “${reviewHit[0].toLowerCase()}”.` : '', policyLink ? `Policy page: ${policyLink.href}` : '', 'This is the site’s own claim.'], 'Open the policy page. Does it explain who checks the facts and how mistakes are corrected?');
  else add('Ac3', 'Ac', 'Has the information been reviewed or refereed?', 'missing', 'No sign of editing, fact-checking or peer review was found.', [pasted ? 'Site policies cannot be checked from pasted text.' : 'Looked for editorial policies, corrections pages and review statements.'], 'With no review process, one person’s mistake goes straight to you. Confirm key facts elsewhere.');

  const claims = thin ? [] : sentences(text).filter((s) => s.length >= 60 && s.length <= 280 && /\d/.test(s) && /\b\d+(?:\.\d+)?\s?(?:%|per ?cent|percent|million|billion|thousand)\b|\b(?:study|survey|research|report|data|according)\b/i.test(s))
    .sort((a, b) => (/%|per ?cent|percent/i.test(b) ? 1 : 0) - (/%|per ?cent|percent/i.test(a) ? 1 : 0)).slice(0, 3).map((s) => quote(s, 260));
  add('Ac4', 'Ac', 'Can you verify any of the information in another source or from personal knowledge?', 'judge', 'This is the most important check, and only you can do it.', [claims.length ? `The app picked ${claims.length} checkable claim${claims.length === 1 ? '' : 's'} from the page. Use the “Check outside the site” buttons to search for them.` : 'No specific, checkable claims (with numbers or named studies) were picked out. Choose a fact yourself.'], 'Open a new tab and search for the claim. Do reliable sources that are not connected to this one say the same thing?', 'Which fact did you check, and where did you confirm it?');

  if (thin) { add('Ac5', 'Ac', 'Does the language or tone seem unbiased and free of emotion?', 'missing', thinNote); add('Ac6', 'Ac', 'Are there spelling, grammar, or typographical errors?', 'missing', thinNote); }
  else {
    const L = hits(text, LOADED), A = hits(text, ABSOLUTE);
    const bang = count(text, /!/g), caps = (text.match(/\b[A-Z]{5,}\b/g) || []).filter((w) => !/^(NASA|UNESCO|UNICEF|COVID|HTTPS?|SARS|OPEC|NAFTA|CUSMA|LGBTQ\w*)$/.test(w)).length;
    const tone = per1000(L.n, wc) + per1000(A.n, wc) * 0.4 + per1000(bang, wc) * 0.5 + per1000(caps, wc) * 0.5;
    add('Ac5', 'Ac', 'Does the language or tone seem unbiased and free of emotion?', tone < 1.5 ? 'strong' : tone < 4.5 ? 'adequate' : 'weak', tone < 1.5 ? 'The language is mostly neutral.' : tone < 4.5 ? 'Some emotional or one-sided language was found.' : 'The language is often emotional or one-sided.',
      [L.n ? `Loaded words: ${topHits(L.found)}` : 'No loaded words from the app’s list were found.', A.n ? `Absolute claims: ${topHits(A.found, 4)}` : '', bang ? `${bang} exclamation mark${bang === 1 ? '' : 's'}.` : '', caps ? `${caps} word${caps === 1 ? '' : 's'} in ALL CAPITALS.` : '', 'A calm tone can still be biased. This check only finds obvious wording.'],
      tone < 1.5 ? 'Ask yourself whose point of view is missing.' : 'Strong feelings in the writing are a signal to look for a calmer source on the same facts.');

    const mis = hits(lower, MISSPELT);
    const doubled = (text.match(/\b([A-Za-z]{2,})\s+\1\b/gi) || []).filter((d) => !/^(that that|had had|is is|very very|so so|no no|bye bye|ha ha)$/i.test(d));
    const punct = count(text, /[!?]{2,}|\s+[,;](?=\s)|,,/g);
    const lowerStarts = sentences(text).filter((s) => /^[a-z]{2,}\s/.test(s) && !/^(iphone|ipad|ebay|e\.g|i\.e|de |van |von )/i.test(s)).length;
    const errs = mis.n + doubled.length + punct + Math.max(0, lowerStarts - 1);
    const manyErrs = errs >= 3 && per1000(errs, wc) >= 4;
    add('Ac6', 'Ac', 'Are there spelling, grammar, or typographical errors?', manyErrs ? 'weak' : 'adequate', errs === 0 ? 'No obvious errors were found in a quick scan.' : manyErrs ? `Many possible errors were found (${errs}).` : `A few possible errors were found (${errs}).`,
      [mis.n ? `Possible misspellings: ${topHits(mis.found)}` : '', doubled.length ? `Repeated words: ${doubled.slice(0, 3).map((d) => `“${d}”`).join(', ')}` : '', lowerStarts > 1 ? `${lowerStarts} sentences start without a capital letter.` : '', punct ? `${punct} punctuation slip${punct === 1 ? '' : 's'} (such as “!!” or a space before a comma).` : '', 'This is a quick scan, not a proofread. It only catches common mistakes, so it never rates this check as “Strong”.'],
      'Read one paragraph closely. Careless writing often goes with careless facts.');
  }

  // ===== PURPOSE =====
  const types = page.jsonld.flatMap(typesOf).join(' ');
  const section = (first(page.meta, 'article:section', 'og:article:section', 'parsely-section') + ' ' + new URL(url).pathname).toLowerCase();
  const adMatches = pasted ? 0 : count(page.raw, AD_HOSTS);
  const sponsored = /\b(sponsored (?:content|post|by)|paid (?:post|partnership|content)|advertorial|affiliate (?:links?|disclosure)|in partnership with|presented by|promoted content)\b/i.exec(page.pageText);
  const S = { sell: hits(lower, SELL), persuade: hits(lower, PERSUADE), teach: hits(lower, TEACH), entertain: hits(lower, ENTERTAIN), opinion: hits(lower, OPINION) };
  const priceTags = count(page.pageText, /(?:\$|£|€)\s?\d+(?:[.,]\d{2})?\b/g);
  const score = {
    inform: 1.5 + (/NewsArticle|ScholarlyArticle|Report|TechArticle|MedicalWebPage|Dataset/.test(types) ? 3 : 0) + (scholarly ? 3 : 0) + Math.min(3, citeScore / 2) + (first(page.meta, 'og:type') === 'article' ? 1 : 0),
    teach: Math.min(5, per1000(S.teach.n, wc) * 0.6) + (/\.(edu|ac\.[a-z]{2})$/.test(site.host) ? 1.5 : 0) + (/Course|LearningResource|HowTo|FAQPage/.test(types) ? 3 : 0),
    sell: Math.min(6, per1000(S.sell.n, wc) * 1.2) + Math.min(3, priceTags / 3) + (/\bProduct\b|Offer|Store/.test(types) ? 4 : 0) + (sponsored ? 2 : 0),
    persuade: Math.min(5, per1000(S.persuade.n, wc) * 1.2) + Math.min(4, per1000(S.opinion.n, wc) * 0.8) + (/opinion|editorial|commentary|op-?ed|column|blog/.test(section) || /OpinionNewsArticle/.test(types) ? 4 : 0),
    entertain: Math.min(5, per1000(S.entertain.n, wc) * 1.2) + (/entertainment|humou?r|satire|celebrity|lifestyle/.test(section) ? 3 : 0),
  };
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  const PLABEL = { inform: 'inform', teach: 'teach', sell: 'sell something', persuade: 'persuade', entertain: 'entertain' };
  const mixed = second[1] >= 2 && top[1] - second[1] < 1.2;
  if (thin) add('P1', 'P', 'What is the purpose of the information? Is it to inform, teach, sell, persuade, or entertain?', 'missing', thinNote, [], '', 'What do you think this page is for?');
  else add('P1', 'P', 'What is the purpose of the information? Is it to inform, teach, sell, persuade, or entertain?', ['inform', 'teach'].includes(top[0]) && !(mixed && ['sell', 'entertain'].includes(second[0])) ? 'strong' : top[0] === 'persuade' || mixed ? 'adequate' : 'weak',
    `Best guess: the main purpose is to ${PLABEL[top[0]]}${mixed ? `, and partly to ${PLABEL[second[0]]}` : ''}.`,
    [S.sell.n || priceTags ? `Selling signals: ${[topHits(S.sell.found, 4), priceTags ? `${priceTags} price${priceTags === 1 ? '' : 's'}` : ''].filter(Boolean).join('; ')}` : '', S.persuade.n ? `Persuading signals: ${topHits(S.persuade.found, 4)}` : '', S.teach.n ? `Teaching signals: ${topHits(S.teach.found, 4)}` : '', S.entertain.n ? `Entertainment signals: ${topHits(S.entertain.found, 4)}` : '', adMatches ? `The page loads advertising from ${adMatches} ad-network reference${adMatches === 1 ? '' : 's'}. Ads pay for many good sites, but heavy advertising can shape what gets published.` : '', 'Purpose is a best guess from wording and page data.'],
    top[0] === 'persuade' ? 'A persuasive source can be used as an example of one viewpoint. Do not use it as your only source of facts.' : top[0] === 'sell' ? 'A page that sells something benefits when you believe it. Find the same facts from a source with nothing to sell.' : top[0] === 'entertain' ? 'Entertainment is not written to be accurate. Find an informational source instead.' : 'Even informational sources choose what to include. Notice what is left out.',
    'Do you agree with this guess? What is this page trying to get the reader to do or believe?');

  const labelled = /opinion|editorial|commentary|op-?ed|analysis|review|sponsored|advertis/.test(section) || /(?:^|\s)(Opinion|Editorial|Commentary|Analysis|Sponsored|OPINION|EDITORIAL|ANALYSIS|SPONSORED)\s*[:|·•—–]/.test(stripTags(page.mainTop).slice(0, 300));
  const aboutFound = !!extras.about || !!page.links.find((l) => l.kind === 'web' && /\babout\b|who we are|our mission|our story/i.test(l.text));
  add('P2', 'P', 'Do the authors or sponsors make their intentions or purpose clear?', pasted ? 'missing' : (aboutLine && (sponsored || labelled || aboutFound)) ? 'strong' : aboutFound || sponsored || labelled ? 'adequate' : 'missing',
    pasted ? 'This cannot be checked from pasted text.' : aboutLine ? 'The site explains who it is and what it is for.' : aboutFound ? 'The site has an About page.' : 'No About page or statement of purpose was found.',
    [aboutLine ? `From the About page: “${quote(aboutLine, 220)}”` : '', sponsored ? `The page discloses a commercial relationship (“${sponsored[0].toLowerCase()}”).` : '', labelled ? 'The article is labelled by type (for example opinion or analysis).' : '', extras.about ? `About page read: ${extras.about.url}` : ''],
    'Sites describe themselves in the best light. Search for who funds or owns the site.');

  if (thin) add('P3', 'P', 'Is the information fact, opinion, or propaganda?', 'missing', thinNote, [], '', 'Is this mostly fact, opinion or propaganda? What makes you say so?');
  else {
    const op = per1000(S.opinion.n, wc), L2 = hits(text, LOADED), ld = per1000(L2.n, wc);
    const kind = (op >= 3 || /opinion|editorial|commentary|op-?ed|column/.test(section)) ? 'opinion' : (ld >= 4 && citeScore < 1.5) ? 'one-sided' : (citeScore >= 1.5 || op < 1) ? 'fact' : 'mixed';
    add('P3', 'P', 'Is the information fact, opinion, or propaganda?', kind === 'fact' ? (citeScore >= 4 ? 'strong' : 'adequate') : kind === 'one-sided' ? 'weak' : 'adequate',
      kind === 'fact' ? 'It is mostly presented as fact.' : kind === 'opinion' ? 'It is mostly opinion.' : kind === 'one-sided' ? 'It uses emotional language with little evidence, a pattern common in propaganda.' : 'It mixes fact and opinion.',
      [S.opinion.n ? `Opinion phrases: ${topHits(S.opinion.found, 5)}` : 'Few opinion phrases (such as “I think” or “we should”) were found.', kind === 'opinion' && labelled ? 'It is labelled as opinion, which is honest practice.' : '', 'Something presented as fact is not necessarily true. That is what the verification step is for.'],
      kind === 'opinion' ? 'You can quote an opinion as an opinion. Name whose opinion it is in your paper.' : 'Find one sentence that is a fact and one that is an opinion. Could a reader easily tell them apart?', 'Is this mostly fact, opinion or propaganda? What makes you say so?');
  }

  return {
    meta: {
      title: site.title, siteName: site.siteName || site.siteGuess || site.host, publisher: site.publisher, host: site.host, description: site.description,
      authors: authors.map((a) => ({ name: a.name, org: !!a.org || (!!site.siteName && a.name.toLowerCase() === site.siteName.toLowerCase()) })),
      published: dates.published ? { y: dates.published.y, m: dates.published.m, d: dates.published.d } : null,
      modified: dates.modified ? { y: dates.modified.y, m: dates.modified.m, d: dates.modified.d } : null,
      wordCount: wc, readingGrade: grade, scholarly, doi: first(page.meta, 'citation_doi'),
    },
    criteria: C, claims, limits,
  };
}

module.exports = { evaluate, parseDate, readingGrade, findAuthors };

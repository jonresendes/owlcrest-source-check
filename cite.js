/* OwlCrest Source Check — citation formatting for a page on a website.
   (c) 2026 Jon Resendes. All rights reserved.
   MLA 9, APA 7 and Chicago 17 (notes-bibliography). Works in the browser and in Node (for tests).
   A source is: { authors:[{name, org}], title, site, publisher, published:{y,m,d}, modified:{y,m,d}, url,
                  accessed:{y,m,d}, includeAccessed (MLA), changes (APA: page is designed to change over time) }

   Patterns followed (checked against the style guides on 2026-11-28):
   MLA 9     Author. "Title of Page." Website Name, Publisher (only if different), Day Mon. Year, URL without https://. Accessed Day Mon. Year. (optional)
             Two authors: Last, First, and First Last. Three or more: Last, First, et al. No author: start with the title.
   APA 7     Author, A. A. (Year, Month Day). Title of page in italics. Site Name. URL
             Site name is left out when it is the same as the author. No author: the title moves to the front. No date: (n.d.).
             "Retrieved Month Day, Year, from URL" only for pages designed to change over time.
   Chicago   Bibliography: Last, First. "Title of Page." Website Name. Publishing Organization. Month Day, Year. URL.
             Note: First Last, "Title of Page," Website Name, Publishing Organization, Month Day, Year, URL.
             Revision date: "Last modified ...". No date at all: "Accessed ...". No author: the site owner leads the bibliography entry. */
(function (root) {
  'use strict';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MLA_M = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  var PARTICLES = /^(van|von|de|del|della|di|da|dos|du|la|le|bin|ibn|al|el|st\.?|ter|ten)$/i;
  var SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv)$/i;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function trim(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function endDot(s) { return /[.?!]["”’)]?$/.test(s) ? s : s + '.'; }
  function sameName(a, b) { return trim(a).toLowerCase().replace(/^the\s+/, '') === trim(b).toLowerCase().replace(/^the\s+/, ''); }

  function splitName(raw) {
    var name = trim(raw).replace(/^(dr|prof|professor|mr|mrs|ms|mx)\.?\s+/i, '').replace(/,\s*(ph\.?d\.?|m\.?d\.?|m\.?sc\.?|m\.?a\.?|b\.?sc\.?|b\.?a\.?|r\.?n\.?|esq\.?)\.?$/i, '');
    if (name.indexOf(',') > 0 && name.split(',').length === 2 && !SUFFIX.test(trim(name.split(',')[1]))) { var p = name.split(','); return { last: trim(p[0]), first: trim(p[1]), suffix: '' }; }
    var t = name.replace(/,/g, '').split(' '), suffix = '';
    if (t.length > 2 && SUFFIX.test(t[t.length - 1])) suffix = t.pop();
    if (t.length === 1) return { last: t[0], first: '', suffix: suffix };
    var i = t.length - 1;
    while (i > 1 && PARTICLES.test(t[i - 1])) i--;
    return { last: t.slice(i).join(' '), first: t.slice(0, i).join(' '), suffix: suffix };
  }
  function inverted(a) { if (a.org) return trim(a.name); var n = splitName(a.name); return n.last + (n.first ? ', ' + n.first : '') + (n.suffix ? ', ' + n.suffix : ''); }
  function natural(a) { if (a.org) return trim(a.name); var n = splitName(a.name); return (n.first ? n.first + ' ' : '') + n.last + (n.suffix ? ' ' + n.suffix : ''); }
  function lastOnly(a) { return a.org ? trim(a.name) : splitName(a.name).last; }
  function apaName(a) {
    if (a.org) return trim(a.name);
    var n = splitName(a.name);
    var ini = n.first.split(/\s+/).filter(Boolean).map(function (w) { return w.split('-').map(function (x) { return x.charAt(0).toUpperCase() + '.'; }).join('-'); }).join(' ');
    return n.last + (ini ? ', ' + ini : '') + (n.suffix ? ', ' + n.suffix : '');
  }
  function list(items, last2, lastMany) { // joins with the right "and" punctuation
    if (items.length <= 1) return items.join('');
    if (items.length === 2) return items[0] + last2 + items[1];
    return items.slice(0, -1).join(', ') + lastMany + items[items.length - 1];
  }
  function authorsOf(s) { return (s.authors || []).filter(function (a) { return a && trim(a.name); }); }
  function shortTitle(t) { var w = trim(t).split(' '); return w.length > 4 ? w.slice(0, 4).join(' ').replace(/[,:;.]+$/, '') : trim(t); }
  function dMY(d, months) { return !d || !d.y ? '' : (d.m ? (d.d ? d.d + ' ' : '') + months[d.m - 1] + ' ' : '') + d.y; }
  function mDY(d) { return !d || !d.y ? '' : d.m ? MONTHS[d.m - 1] + (d.d ? ' ' + d.d + ',' : '') + ' ' + d.y : String(d.y); }
  function bareUrl(u) { return trim(u).replace(/^https?:\/\//i, ''); }

  function mla(s) {
    var A = authorsOf(s), title = trim(s.title), site = trim(s.site), pub = trim(s.publisher), parts = [];
    if (A.length === 1 && A[0].org && site && sameName(A[0].name, site)) A = [];
    if (A.length === 1) parts.push(endDot(esc(inverted(A[0]))));
    else if (A.length === 2) parts.push(endDot(esc(inverted(A[0]) + ', and ' + natural(A[1]))));
    else if (A.length > 2) parts.push(esc(inverted(A[0])) + ', et al.');
    if (title) parts.push('“' + esc(endDot(title)) + '”');
    var c = [];
    if (site) c.push('<i>' + esc(site) + '</i>');
    if (pub && !sameName(pub, site)) c.push(esc(pub));
    var date = dMY(s.published || s.modified, MLA_M); if (date) c.push(esc(date));
    if (s.url) c.push(esc(bareUrl(s.url)));
    if (c.length) parts.push(endDot(c.join(', ')));
    if (s.accessed && (s.includeAccessed === true || (s.includeAccessed == null && !s.published && !s.modified))) parts.push('Accessed ' + esc(dMY(s.accessed, MLA_M)) + '.');
    var inText = A.length ? (A.length === 1 ? lastOnly(A[0]) : A.length === 2 ? lastOnly(A[0]) + ' and ' + lastOnly(A[1]) : lastOnly(A[0]) + ' et al.') : '“' + shortTitle(title || site) + '”';
    return { html: parts.join(' '), inText: '(' + esc(inText) + ')' };
  }

  function apa(s) {
    var A = authorsOf(s), title = trim(s.title), site = trim(s.site), d = s.published || s.modified, parts = [];
    var names = A.slice(0, 20).map(apaName);
    var date = '(' + (d && d.y ? d.y + (d.m ? ', ' + MONTHS[d.m - 1] + (d.d ? ' ' + d.d : '') : '') : 'n.d.') + ').';
    var t = title ? '<i>' + esc(endDot(title)) + '</i>' : '';
    if (names.length) { parts.push(endDot(esc(list(names, ', & ', ', & ')))); parts.push(date); if (t) parts.push(t); }
    else { if (t) parts.push(t); parts.push(date); }
    if (site && !(A.length === 1 && sameName(A[0].name, site))) parts.push(endDot(esc(site)));
    if (s.url) parts.push((s.changes && s.accessed ? 'Retrieved ' + esc(mDY(s.accessed)) + ', from ' : '') + esc(trim(s.url)));
    var yr = d && d.y ? d.y : 'n.d.';
    var who = A.length ? (A.length === 1 ? lastOnly(A[0]) : A.length === 2 ? lastOnly(A[0]) + ' & ' + lastOnly(A[1]) : lastOnly(A[0]) + ' et al.') : '<i>' + esc(shortTitle(title || site)) + '</i>';
    return { html: parts.join(' '), inText: '(' + (A.length ? esc(who) : who) + ', ' + yr + ')' };
  }

  function chicago(s) {
    var A = authorsOf(s), title = trim(s.title), site = trim(s.site), pub = trim(s.publisher), parts = [], note = [];
    var ownerOnly = A.length === 1 && A[0].org && site && sameName(A[0].name, site);
    if (ownerOnly) A = [];
    if (A.length) {
      var shown = A.slice(0, 10).map(function (a, i) { return i === 0 ? inverted(a) : natural(a); });
      parts.push(endDot(esc(list(shown, ', and ', ', and ')) + (A.length > 10 ? ', et al' : '')));
      note.push(esc(A.length > 3 ? natural(A[0]) + ' et al.' : list(A.map(natural), ' and ', ', and ')));
    } else if (site) parts.push(endDot(esc(site)));
    if (title) { parts.push('“' + esc(endDot(title)) + '”'); note.push('“' + esc(title.replace(/[.]$/, '')) + ',”'); }
    if (site && A.length) parts.push(endDot(esc(site)));
    if (site) note.push(esc(site));
    if (pub && !sameName(pub, site) && !(A.length === 1 && sameName(A[0].name, pub))) { parts.push(endDot(esc(pub))); note.push(esc(pub)); }
    var dateTxt = s.published ? mDY(s.published) : s.modified ? 'Last modified ' + mDY(s.modified) : s.accessed ? 'Accessed ' + mDY(s.accessed) : '';
    if (dateTxt) { parts.push(esc(dateTxt) + '.'); note.push(esc(dateTxt.charAt(0).toLowerCase() === 'l' || dateTxt.charAt(0) === 'A' ? dateTxt.charAt(0).toLowerCase() + dateTxt.slice(1) : dateTxt)); }
    if (s.url) { parts.push(esc(trim(s.url)) + '.'); note.push(esc(trim(s.url))); }
    var n = note.join(', ').replace(/,”,/g, ',”') + '.';
    return { html: parts.join(' '), inText: n, inTextLabel: 'Footnote' };
  }

  // Things a generator cannot get right by itself. Shown beside every citation.
  function warnings(s, style) {
    var w = [], A = authorsOf(s), title = trim(s.title);
    if (!A.length) w.push('No author is entered. Look for a byline or an organisation that is responsible for the page. If there truly is none, the citation starts with the title (MLA, APA) or the site (Chicago).');
    if (!title) w.push('The title is missing. Copy it from the top of the page.');
    if (!trim(s.site)) w.push('The website name is missing. It is usually in the header or the browser tab.');
    if (!s.published && s.modified) w.push('Only an “updated” date was found, so the citation uses it. Use it only if the update applies to the part you are citing. APA says to ignore “last reviewed” dates.');
    if (!s.published && !s.modified) w.push('No date is entered. APA will show “n.d.” (no date). Check the page once more before accepting that.');
    if (title && /[|]| [-–—] [A-Z][\w .&]+$/.test(title)) w.push('The title may still include the website name at the end. Remove it if so.');
    if (title && title === title.toUpperCase() && /[A-Z]{4}/.test(title)) w.push('The title is in ALL CAPITALS. Retype it with normal capitals.');
    if ((!style || style === 'apa') && title && (title.match(/\b[A-Z][a-z]+/g) || []).length > 3) w.push('APA uses sentence case for titles: capitalise only the first word, the first word after a colon, and proper nouns. Adjust the title for APA if needed.');
    if (!style || style === 'chicago') w.push('Chicago: the website name is not in italics unless the site is a blog or a publication that also exists in print (such as a newspaper). Check which yours is.');
    A.forEach(function (a) { if (!a.org && trim(a.name).split(' ').length === 1) w.push('“' + trim(a.name) + '” looks like one name only. Enter the full name, or tick “organisation” if it is a group.'); });
    return w;
  }

  function format(style, s) { return style === 'apa' ? apa(s) : style === 'chicago' ? chicago(s) : mla(s); }
  function plain(html) { return String(html).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
  function sortKey(style, s) { return plain(format(style, s).html).replace(/^[“"'‘(]+/, '').replace(/^(a|an|the)\s+/i, '').toLowerCase(); }

  var api = { format: format, mla: mla, apa: apa, chicago: chicago, warnings: warnings, plain: plain, sortKey: sortKey, splitName: splitName, STYLES: { mla: 'MLA 9', apa: 'APA 7', chicago: 'Chicago 17' } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cite = api;
})(typeof self !== 'undefined' ? self : this);

/* OwlCrest Source Check — student app. Plain JavaScript, no libraries.
   (c) 2026 Jon Resendes. All rights reserved. */
(function () {
  'use strict';
  var CFG = window.SOURCE_CHECK_CONFIG || {};
  var KEY = 'owlcrest.sourcecheck.v1';
  var params = new URLSearchParams(location.search);
  var EMBED = params.get('embed') === '1' || window.self !== window.top;
  var view = document.getElementById('view');
  var memory = null; // fallback when storage is unavailable

  var LETTERS = [
    ['C', 'Currency', 'The timeline of the information'], ['R', 'Relevance', 'The importance of the information for your needs'],
    ['A', 'Authority', 'The source of the information'], ['Ac', 'Accuracy', 'The reliability, truthfulness, or correctness of the content'],
    ['P', 'Purpose', 'The reason the information exists'],
  ];
  var FLAGS = { strong: 'Strong', adequate: 'Adequate', weak: 'Weak', missing: 'Missing', judge: 'Your call' };
  var FLAG_HELP = { strong: 'clear evidence was found', adequate: 'acceptable, with something to keep in mind', weak: 'a reason to be careful', missing: 'could not be found or checked', judge: 'software cannot decide; you must' };
  var NEEDS = { fast: 'Changes quickly (science, technology, health, current events)', medium: 'Changes slowly (most social science, geography, business)', timeless: 'Does not go out of date (history, literature, philosophy)' };
  var DECISIONS = { use: 'I will use this source', caution: 'I will use it with caution', no: 'I will not use this source' };

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { var d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }
  function dateStr(d) { return !d || !d.y ? '' : d.y + (d.m ? '-' + String(d.m).padStart(2, '0') + (d.d ? '-' + String(d.d).padStart(2, '0') : '') : ''); }
  function parseDateStr(s) { var m = String(s || '').trim().match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/); if (!m) return null; var o = { y: +m[1], m: m[2] ? +m[2] : null, d: m[3] ? +m[3] : null }; return o.y < 1000 || (o.m && (o.m < 1 || o.m > 12)) || (o.d && (o.d < 1 || o.d > 31)) ? null : o; }
  function niceDate(iso) { try { return new Date(iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return ''; } }
  function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function search(q) { return 'https://www.google.com/search?q=' + encodeURIComponent(q); }

  // ---------- storage ----------
  function load() {
    var s;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = memory; }
    if (!s || !Array.isArray(s.projects)) s = { projects: [], current: null, profile: { name: '', cls: '' } };
    if (!s.projects.length) { var p = { id: uid(), name: 'My research project', question: '', need: 'medium', style: 'mla', sources: [] }; s.projects.push(p); s.current = p.id; }
    if (!s.profile) s.profile = { name: '', cls: '' };
    if (!s.projects.some(function (p) { return p.id === s.current; })) s.current = s.projects[0].id;
    return s;
  }
  var state = load();
  function save() { memory = state; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Could not save on this device. Print your report before closing.'); } }
  function project() { return state.projects.find(function (p) { return p.id === state.current; }); }
  function findSource(id) { for (var i = 0; i < state.projects.length; i++) { var s = state.projects[i].sources.find(function (x) { return x.id === id; }); if (s) return { src: s, proj: state.projects[i] }; } return null; }
  function citeOf(src) { var c = src.cite; return { authors: c.authors, title: c.title, site: c.site, publisher: c.publisher, published: c.published, modified: c.modified, url: c.url, accessed: c.accessed, includeAccessed: c.includeAccessed, changes: c.changes }; }
  function tally(src) { var t = { strong: 0, adequate: 0, weak: 0, missing: 0, judge: 0 }; src.result.criteria.forEach(function (c) { t[c.flag]++; }); return t; }
  function judged(src) { var j = src.result.criteria.filter(function (c) { return c.flag === 'judge'; }); return { total: j.length, done: j.filter(function (c) { return (src.notes[c.id] || '').trim().length > 2; }).length }; }

  // ---------- views ----------
  function projectPicker() {
    return '<label for="proj">Project</label><div class="row"><select id="proj" class="grow">' + state.projects.map(function (p) { return '<option value="' + p.id + '"' + (p.id === state.current ? ' selected' : '') + '>' + esc(p.name) + ' (' + p.sources.length + ')</option>'; }).join('') +
      '</select><button class="btn ghost small" data-act="new-project" type="button">New</button><button class="btn ghost small" data-act="rename-project" type="button">Rename</button></div>';
  }

  function viewCheck(prefill) {
    var p = project(); prefill = prefill || {};
    return '<h1>Check a source</h1><p class="lead">' + (CFG.reader ? 'Paste the link to a web page. The app reads it and reports on its Currency, Relevance, Authority, Accuracy and Purpose. Then you finish the judgement.' : 'Paste the link to a web page and its text. The app reports on its Currency, Relevance, Authority, Accuracy and Purpose. Then you finish the judgement.') + '</p>' +
      '<form id="checkForm" class="card" novalidate>' + projectPicker() +
      '<label for="question">Your research question <span class="hint">Used to estimate how relevant the source is.</span></label><textarea id="question" placeholder="e.g. How do microplastics affect the Great Lakes?">' + esc(p.question) + '</textarea>' +
      '<label for="need">How quickly does your topic change?</label><select id="need">' + Object.keys(NEEDS).map(function (k) { return '<option value="' + k + '"' + (p.need === k ? ' selected' : '') + '>' + NEEDS[k] + '</option>'; }).join('') + '</select>' +
      '<label for="url">Link to the source</label><input id="url" type="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://…" value="' + esc(prefill.url || '') + '">' +
      '<details class="plain" id="pasteBox"' + (prefill.paste || !CFG.reader ? ' open' : '') + '><summary>' + (CFG.reader ? 'Page blocked, or behind a login? Paste the text instead' : 'Paste the article text') + '</summary>' +
      '<label for="pasted">Article text <span class="hint">Copy the article from the page and paste it here. Keep the link above so it can be cited.</span></label><textarea id="pasted" style="min-height:140px"></textarea></details>' +
      '<div id="formMsg"></div><button class="btn gold block" id="goBtn" type="submit" style="margin-top:14px">Analyse this source</button></form>' +
      '<div class="card"><h2>How to read the flags</h2><div class="legend">' + Object.keys(FLAGS).map(function (f) { return '<span class="flag ' + f + '">' + FLAGS[f] + '</span>'; }).join('') + '</div>' +
      '<p style="font-size:.92rem;margin:0">The app gathers evidence. It does not decide whether a source is true. A page can earn many “Strong” flags and still be wrong, so the checks marked <b>Your call</b> matter most.</p></div>';
  }

  function viewSources() {
    var p = project();
    var hosts = {}; p.sources.forEach(function (s) { hosts[s.result.meta.host || s.cite.url] = 1; });
    var html = '<h1>My sources</h1><div class="card">' + projectPicker() + (p.question ? '<p style="margin:10px 0 0;font-size:.92rem"><b>Research question:</b> ' + esc(p.question) + '</p>' : '') + '</div>';
    if (!p.sources.length) return html + '<div class="card empty"><p>No sources in this project yet.</p><a class="btn" href="#/check">Check your first source</a></div>';
    var n = p.sources.length, h = Object.keys(hosts).length;
    html += '<div class="banner ' + (n >= 3 && h >= 3 ? 'info' : 'warn') + '"><p><b>Variety:</b> ' + n + ' source' + (n === 1 ? '' : 's') + ' from ' + h + ' different website' + (h === 1 ? '' : 's') + '. ' + (n >= 3 && h >= 3 ? 'Good. You can compare what they say.' : 'Aim for at least three sources from three different publishers before you choose.') + '</p></div>';
    html += p.sources.map(function (s) {
      var t = tally(s), d = s.decision.choice;
      return '<a class="card srcitem" href="#/source/' + s.id + '"><h3>' + esc(s.cite.title || s.cite.url) + '</h3><div class="src-url">' + esc(s.result.meta.host || '') + ' · checked ' + niceDate(s.result.analysedAt) + '</div><div class="tally">' +
        '<span class="badge ' + (d || 'open') + '">' + (d ? { use: 'Using', caution: 'Using with caution', no: 'Not using' }[d] : 'Not decided') + '</span>' +
        Object.keys(FLAGS).filter(function (f) { return t[f]; }).map(function (f) { return '<span class="flag ' + f + '">' + t[f] + ' ' + FLAGS[f].toLowerCase() + '</span>'; }).join('') + '</div></a>';
    }).join('');
    return html + '<div class="row end no-print"><a class="btn" href="#/check">Check another source</a><button class="btn danger small" data-act="delete-project" type="button">Delete project</button></div>';
  }

  function critHtml(src, c) {
    var note = src.notes[c.id] || '', isJ = c.flag === 'judge';
    return '<div class="crit" id="crit-' + c.id + '"><span class="flag ' + c.flag + '">' + FLAGS[c.flag] + '</span><p class="q">' + esc(c.q) + '</p><p class="sum">' + esc(c.summary) + '</p>' +
      (c.evidence.length ? '<ul>' + c.evidence.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '') +
      (c.next ? '<p class="next"><b>Next step:</b> ' + esc(c.next) + '</p>' : '') +
      (isJ || c.ask ? '<div class="mine"><label for="n-' + c.id + '">' + esc(c.ask || 'Your notes') + '</label><textarea class="no-print" id="n-' + c.id + '" data-note="' + c.id + '" placeholder="Write your answer…">' + esc(note) + '</textarea><p class="print-only" data-noteprint="' + c.id + '">' + (esc(note) || '<i>(not answered)</i>') + '</p></div>'
        : '<details class="plain no-print"' + (note ? ' open' : '') + '><summary>Add my own note</summary><textarea data-note="' + c.id + '" aria-label="Your note for this check">' + esc(note) + '</textarea></details>' + (note ? '<p class="print-only"><b>My note:</b> ' + esc(note) + '</p>' : '')) + '</div>';
  }

  function citeBlock(src, style) {
    var f = Cite.format(style, citeOf(src)), w = Cite.warnings(citeOf(src), style);
    return '<div class="banner info no-print"><p><b>Double-check every citation.</b> It was built by software from what it could read on the page, so details can be wrong or missing. Compare it with the page and your teacher’s style guide before you use it.</p></div>' +
      '<div class="seg no-print" role="group" aria-label="Citation style">' + Object.keys(Cite.STYLES).map(function (k) { return '<button type="button" data-style="' + k + '" aria-pressed="' + (k === style) + '">' + Cite.STYLES[k] + '</button>'; }).join('') + '</div>' +
      '<p class="print-only"><b>' + Cite.STYLES[style] + '</b></p><p class="cite-out" id="citeOut">' + f.html + '</p>' +
      '<p class="intext">' + (f.inTextLabel || 'In-text') + ': <code>' + f.inText + '</code></p>' +
      '<div class="row no-print"><button class="btn small" data-act="copy-cite" type="button">Copy citation</button><button class="btn ghost small" data-act="copy-intext" type="button">Copy ' + (f.inTextLabel || 'in-text').toLowerCase() + '</button></div>' +
      (w.length ? '<div class="banner warn" style="margin-top:12px"><p><b>Check before you hand it in</b></p><ul class="warns">' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<p class="checked-line ' + (src.cite.checked ? 'yes' : 'no') + '">' + (src.cite.checked ? '✓ You compared this citation with the page on ' + niceDate(src.cite.checked) + '.' : '! Not yet compared with the page.') + '</p>';
  }

  function citeEditor(src) {
    var c = src.cite;
    return '<details class="plain no-print" id="citeEdit"><summary>Fix the citation details</summary>' +
      '<label>Authors <span class="hint">One per line, written as First Last. Tick “organisation” for a group such as Health Canada.</span></label><div id="authors">' +
      c.authors.map(function (a, i) { return '<div class="author-row"><input type="text" data-author="' + i + '" value="' + esc(a.name) + '" aria-label="Author ' + (i + 1) + '"><label><input type="checkbox" data-org="' + i + '"' + (a.org ? ' checked' : '') + '> organisation</label><button class="x" type="button" data-act="del-author" data-i="' + i + '" aria-label="Remove author">✕</button></div>'; }).join('') +
      '</div><button class="btn ghost small" type="button" data-act="add-author">Add an author</button>' +
      '<label for="c-title">Title of the page</label><input type="text" id="c-title" data-cite="title" value="' + esc(c.title) + '">' +
      '<div class="two"><div><label for="c-site">Website name</label><input type="text" id="c-site" data-cite="site" value="' + esc(c.site) + '"></div><div><label for="c-pub">Publisher <span class="hint">Only if different from the website name.</span></label><input type="text" id="c-pub" data-cite="publisher" value="' + esc(c.publisher) + '"></div>' +
      '<div><label for="c-date">Date published <span class="hint">2025-03-14, 2025-03 or 2025</span></label><input type="text" id="c-date" data-citedate="published" inputmode="numeric" value="' + dateStr(c.published) + '"></div><div><label for="c-mod">Date updated</label><input type="text" id="c-mod" data-citedate="modified" inputmode="numeric" value="' + dateStr(c.modified) + '"></div>' +
      '<div><label for="c-acc">Date you accessed it</label><input type="text" id="c-acc" data-citedate="accessed" inputmode="numeric" value="' + dateStr(c.accessed) + '"></div><div><label for="c-url">Link</label><input type="text" id="c-url" data-cite="url" value="' + esc(c.url) + '"></div></div>' +
      '<label class="tickrow"><input type="checkbox" id="c-incl"' + (c.includeAccessed ? ' checked' : '') + '> <span>MLA: add “Accessed” and the date I read it. <span class="hint">Optional in MLA. Recommended when the page has no date, or if your teacher asks for it.</span></span></label>' +
      '<label class="tickrow"><input type="checkbox" id="c-chg"' + (c.changes ? ' checked' : '') + '> <span>APA: this page is designed to change over time. <span class="hint">For example a wiki or live statistics. Adds “Retrieved … from”. Leave unticked for a normal article.</span></span></label></details>';
  }

  function viewSource(id) {
    var hit = findSource(id);
    if (!hit) return '<div class="card empty"><p>That source is no longer saved on this device.</p><a class="btn" href="#/sources">Back to my sources</a></div>';
    var src = hit.src, proj = hit.proj, r = src.result, m = r.meta, j = judged(src), style = proj.style || 'mla';
    var hosts = {}; proj.sources.forEach(function (s) { hosts[s.result.meta.host] = 1; });
    var html = '<p class="no-print"><a href="#/sources">‹ My sources</a></p>' +
      '<div class="card"><p class="brand-name" style="color:var(--gold-dark)">CRAAP source report</p><h1 class="src-title">' + esc(src.cite.title || 'Untitled page') + '</h1><p class="src-url">' + esc(r.finalUrl) + '</p>' +
      '<p style="font-size:.9rem;margin:8px 0 0">Checked ' + niceDate(r.analysedAt) + (r.mode === 'pasted' ? ' from text you pasted' : ' · ' + r.pagesRead.length + ' page' + (r.pagesRead.length === 1 ? '' : 's') + ' read' + (r.linksTested ? ', ' + r.linksTested + ' links tested' : '')) + (m.wordCount ? ' · ' + m.wordCount.toLocaleString('en-CA') + ' words' : '') + '</p>' +
      (proj.question ? '<p style="font-size:.9rem;margin:6px 0 0"><b>Research question:</b> ' + esc(proj.question) + '</p>' : '') +
      '<div class="two"><div><label for="p-name">Student name</label><input type="text" id="p-name" data-profile="name" value="' + esc(state.profile.name) + '"></div><div><label for="p-cls">Class / teacher</label><input type="text" id="p-cls" data-profile="cls" value="' + esc(state.profile.cls) + '"></div></div></div>';
    if (r.limits && r.limits.length) html += '<div class="banner warn">' + r.limits.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';

    html += '<div class="tiles">' + LETTERS.map(function (L) {
      var cs = r.criteria.filter(function (c) { return c.letter === L[0]; });
      return '<a class="tile" href="#sec-' + L[0] + '" data-jump="' + L[0] + '" aria-label="' + L[1] + ': ' + cs.map(function (c) { return FLAGS[c.flag]; }).join(', ') + '"><b>' + L[0].charAt(0) + '</b><span>' + L[1] + '</span><i>' + cs.map(function (c) { return '<span class="dot ' + c.flag + '"></span>'; }).join('') + '</i></a>';
    }).join('') + '</div><div class="legend">' + Object.keys(FLAGS).map(function (f) { return '<span class="flag ' + f + '" title="' + FLAG_HELP[f] + '">' + FLAGS[f] + '</span>'; }).join('') + '</div>' +
      '<div class="card"><b>Your judgement: <span id="jdone">' + j.done + '</span> of ' + j.total + ' answered</b><div class="progress"><div id="jbar" style="width:' + (j.total ? Math.round(100 * j.done / j.total) : 0) + '%"></div></div><p class="hint" style="margin:0">The report is not finished until you answer the “Your call” questions and record your decision.</p></div>';

    LETTERS.forEach(function (L, i) {
      var cs = r.criteria.filter(function (c) { return c.letter === L[0]; });
      html += '<details class="sec" id="sec-' + L[0] + '"' + (i === 0 ? ' open' : '') + '><summary><span class="ltr">' + L[0].charAt(0) + '</span><div><h2>' + L[1] + '</h2><small>' + L[2] + '</small></div></summary>' +
        (L[0] === 'R' ? '<div class="crit" style="background:#fbf8ee"><p style="margin:0;font-size:.92rem">This project has <b>' + proj.sources.length + ' source' + (proj.sources.length === 1 ? '' : 's') + '</b> from <b>' + Object.keys(hosts).length + ' website' + (Object.keys(hosts).length === 1 ? '' : 's') + '</b> so far.</p></div>' : '') +
        cs.map(function (c) { return critHtml(src, c); }).join('') + '</details>';
    });

    // lateral reading
    var people = src.cite.authors.filter(function (a) { return a.name; });
    var siteName = src.cite.site || m.host;
    html += '<div class="card"><h2>Check outside the site</h2><p style="font-size:.92rem">Professional fact-checkers do not trust what a site says about itself. They open a new tab and see what others say. Do the same before you decide.</p><div class="linkbtns no-print">' +
      people.slice(0, 2).map(function (a) { return '<a class="btn ghost small" target="_blank" rel="noopener" href="' + search('"' + a.name + '" ' + (a.org ? '' : siteName)) + '">Who is ' + esc(a.name) + '?</a>'; }).join('') +
      '<a class="btn ghost small" target="_blank" rel="noopener" href="https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(siteName) + '">' + esc(siteName) + ' on Wikipedia</a>' +
      '<a class="btn ghost small" target="_blank" rel="noopener" href="' + search('"' + siteName + '" -site:' + m.host + ' reliability OR bias OR funding') + '">What others say about it</a></div>' +
      (r.claims.length ? '<h3 style="margin-top:14px">Claims you could verify</h3>' + r.claims.map(function (c) { return '<div class="claim"><q>' + esc(c) + '</q><a class="btn ghost small no-print" target="_blank" rel="noopener" href="' + search(c.replace(/[“”"]/g, '').split(' ').slice(0, 16).join(' ') + ' -site:' + m.host) + '">Search for this claim</a></div>'; }).join('') : '') + '</div>';

    html += '<div class="card"><h2>Citation</h2><div id="citeBlock">' + citeBlock(src, style) + '</div>' + citeEditor(src) + '</div>';

    html += '<div class="card"><h2>My decision</h2><div class="choice" role="radiogroup" aria-label="Decision">' + Object.keys(DECISIONS).map(function (k) { return '<label><input type="radio" name="decision" value="' + k + '"' + (src.decision.choice === k ? ' checked' : '') + '> ' + DECISIONS[k] + '</label>'; }).join('') +
      '</div><label for="reason">Because… <span class="hint">Explain using evidence from this report. This becomes your annotation in the bibliography.</span></label><textarea class="no-print" id="reason" placeholder="e.g. The author is a freshwater scientist, the article links to its studies, and I confirmed the 22 million pounds figure on a government site.">' + esc(src.decision.reason) + '</textarea><p class="print-only" id="reasonPrint">' + (esc(src.decision.reason) || '<i>(no reason given)</i>') + '</p></div>';

    html += '<div class="row no-print"><button class="btn gold grow" data-act="print" type="button">Print or save as PDF</button>' + (EMBED ? '<button class="btn grow" data-act="send" type="button">Send to Summitide</button>' : '') + '</div>' +
      '<div class="row no-print" style="margin-top:10px"><button class="btn ghost small" data-act="expand" type="button">Open all sections</button><button class="btn ghost small" data-act="recheck" type="button">Check again</button><button class="btn danger small" data-act="delete-source" type="button">Delete</button></div>' +
      '<p class="hint credit">' + CRAAP_CREDIT + ' ' + CRAAP_CHANGES + '</p>';
    return html;
  }

  function viewBib() {
    var p = project(), style = p.style || 'mla';
    var annot = !!p.annotated, list = p.sources.filter(function (s) { return s.decision.choice !== 'no'; });
    var skipped = p.sources.length - list.length;
    list = list.slice().sort(function (a, b) { return Cite.sortKey(style, citeOf(a)) < Cite.sortKey(style, citeOf(b)) ? -1 : 1; });
    var heading = { mla: 'Works Cited', apa: 'References', chicago: 'Bibliography' }[style];
    var html = '<h1 class="no-print">Bibliography</h1><div class="card no-print">' + projectPicker() + '<div class="seg" role="group" aria-label="Citation style" style="margin-top:12px">' + Object.keys(Cite.STYLES).map(function (k) { return '<button type="button" data-bibstyle="' + k + '" aria-pressed="' + (k === style) + '">' + Cite.STYLES[k] + '</button>'; }).join('') + '</div>' +
      '<label style="font-weight:400;display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" id="annot"' + (annot ? ' checked' : '') + '> Annotated (adds your decision and reason under each source)</label></div>';
    if (!list.length) return html + '<div class="card empty"><p>' + (skipped ? 'Every source in this project is marked “not using”.' : 'No sources in this project yet.') + '</p><a class="btn" href="#/check">Check a source</a></div>';
    html += '<div class="card"><h2 style="text-align:center">' + (annot ? 'Annotated ' : '') + heading + '</h2><ul class="bib" id="bibList">' + list.map(function (s) {
      return '<li>' + Cite.format(style, citeOf(s)).html + (annot ? '<p class="annot">' + (s.decision.choice ? esc(DECISIONS[s.decision.choice]) + '. ' : '') + esc(s.decision.reason || 'No annotation written yet.') + '</p>' : '') + '</li>';
    }).join('') + '</ul></div>' + (skipped ? '<p class="hint no-print">' + skipped + ' source' + (skipped === 1 ? '' : 's') + ' marked “not using” left out.</p>' : '') +
      '<div class="row no-print"><button class="btn grow" data-act="copy-bib" type="button">Copy all</button><button class="btn ghost grow" data-act="print" type="button">Print or save as PDF</button></div>' +
      '<div class="banner info no-print" style="margin-top:12px"><p><b>Double-check every entry.</b> Citations built by software can have wrong or missing details. Compare each one with its page before you hand this in.</p></div>' +
      '<p class="hint no-print" style="margin-top:10px">Entries are in alphabetical order. In your paper, use a hanging indent and double spacing if your teacher asks for it.</p>';
    return html;
  }

  // CRAAP wording credit (CC BY 4.0 requires it). Keep this wherever the questions appear.
  var CC_URL = 'https://creativecommons.org/licenses/by/4.0/';
  var CRAAP_URL = 'https://library.csuchico.edu/sites/default/files/craap-test.pdf';
  var CRAAP_CREDIT = 'CRAAP questions adapted from <a href="' + CRAAP_URL + '" target="_blank" rel="noopener">“Evaluating Information – Applying the CRAAP Test”</a> by Sarah Blakeslee, Meriam Library, California State University, Chico, licensed under <a href="' + CC_URL + '" target="_blank" rel="noopener">CC BY 4.0</a>.';
  var CRAAP_CHANGES = 'Changes: lightly edited for Grade 9 to 12 students (Canadian spelling, small wording changes), and each question turned into an automated check with flags, evidence and next steps. This app is not made or endorsed by California State University, Chico or Meriam Library.';

  function viewGuide() {
    var G = [
      ['Currency', 'The timeline of the information', ['When was the information published or posted?', 'Has the information been revised or updated?', 'Does the topic require current information, or will older sources work as well?', 'Are the links functional?']],
      ['Relevance', 'The importance of the information for your needs', ['Does the information relate to your topic or answer your question?', 'Who is the intended audience?', 'Is the information at an appropriate level (not too low or too advanced)?', 'Have you looked at a variety of sources before determining this is the one you will use?', 'Would you be comfortable citing this source in your research paper?']],
      ['Authority', 'The source of the information', ['Who is the author, publisher, source, or sponsor of the information?', 'What are the author’s credentials or organisational affiliations?', 'Is the author qualified to write on the topic?', 'Is there contact information such as a publisher or email address?', 'Does the URL reveal anything about the author or the source? Examples: .gov, .com, .edu, .net']],
      ['Accuracy', 'The reliability, truthfulness, or correctness of the content', ['Where does the information come from?', 'Is the information supported by evidence?', 'Has the information been reviewed or refereed?', 'Can you verify any of the information in another source or from personal knowledge?', 'Does the language or tone seem unbiased and free of emotion?', 'Are there spelling, grammar, or typographical errors?']],
      ['Purpose', 'The reason the information exists', ['What is the purpose of the information? Is it to inform, teach, sell, persuade, or entertain?', 'Do the authors or sponsors make their intentions or purpose clear?', 'Is the information fact, opinion, or propaganda?']],
    ];
    return '<h1>The CRAAP method</h1><p class="lead">Five things to ask about any source before you use it in your research.</p><div class="card guide">' + G.map(function (g) { return '<h3><span style="color:var(--gold-dark)">' + g[0].charAt(0) + '</span>' + g[0].slice(1) + '</h3><p class="hint" style="margin:0 0 4px"><i>' + g[1] + '</i></p><ul>' + g[2].map(function (q) { return '<li>' + q + '</li>'; }).join('') + '</ul>'; }).join('') + '</div>' +
      '<div class="card"><h2>Where the CRAAP test comes from</h2><p style="font-size:.92rem">The CRAAP test was created by librarian Sarah Blakeslee at Meriam Library, California State University, Chico. ' + CRAAP_CREDIT + '</p><p class="hint" style="margin:0">' + CRAAP_CHANGES + '</p></div>' +
      '<div class="card"><h2>What this app can and cannot do</h2><ul style="padding-left:1.2em;margin:0"><li><b>It can</b> find dates, authors, contact details, links, sources and warning signs in the wording, and show you where it found them.</li><li><b>It cannot</b> tell whether a claim is true, whether an author is really an expert, or whether the source answers your question. Those are yours.</li><li><b>A checklist can be fooled.</b> A misleading site can look professional and pass most checks. That is why the app sends you outside the site to see what others say.</li></ul></div>';
  }

  // ---------- render / routing ----------
  function route() { var h = location.hash.replace(/^#\/?/, '').split('/'); return { name: h[0] || 'check', id: h[1] }; }
  function render(prefill) {
    var r = route();
    document.querySelectorAll('.tabs a').forEach(function (a) { var on = a.dataset.tab === r.name || (r.name === 'source' && a.dataset.tab === 'sources'); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    view.innerHTML = r.name === 'sources' ? viewSources() : r.name === 'source' ? viewSource(r.id) : r.name === 'bib' ? viewBib() : r.name === 'guide' ? viewGuide() : viewCheck(prefill);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { render(); });

  // ---------- analysing ----------
  function newSource(result, url) {
    var m = result.meta;
    return { id: uid(), result: result, notes: {}, decision: { choice: '', reason: '' },
      cite: { authors: (m.authors || []).map(function (a) { return { name: a.name, org: !!a.org }; }), title: m.title || '', site: m.siteName || '', publisher: m.publisher && m.publisher !== m.siteName ? m.publisher : '', published: m.published || null, modified: m.modified || null, url: result.finalUrl || url, accessed: today(), includeAccessed: !(m.published || m.modified), changes: false, checked: '' } };
  }
  function analyse(form, replaceId) {
    var p = project(), btn = form.querySelector('#goBtn'), msg = form.querySelector('#formMsg');
    var url = form.querySelector('#url').value.trim(), pasted = form.querySelector('#pasted').value.trim();
    p.question = form.querySelector('#question').value.trim(); p.need = form.querySelector('#need').value; save();
    if (!url) { msg.innerHTML = '<div class="banner err"><p>Paste the link to the source first.</p></div>'; form.querySelector('#url').focus(); return; }
    function done(result) {
      var src = newSource(result, url);
      if (replaceId) { var old = findSource(replaceId); if (old) { src.id = old.src.id; src.notes = old.src.notes; src.decision = old.src.decision; old.proj.sources[old.proj.sources.indexOf(old.src)] = src; } }
      else p.sources.unshift(src);
      save(); location.hash = '#/source/' + src.id;
    }
    function failed(e) {
      e = e || {};
      var canPaste = ['ROBOTS', 'BLOCKED', 'EMPTY', 'NOT_HTML', 'TIMEOUT', 'UNREACHABLE', 'SERVER', 'NETWORK', 'NO_READER', 'ORIGIN'].indexOf(e.code) >= 0;
      msg.innerHTML = '<div class="banner err"><p><b>Could not check that page.</b> ' + esc(e.message || 'Something went wrong.') + '</p>' + (canPaste && e.code !== 'NO_READER' ? '<p>Open the page yourself, copy the article text, and paste it in the box below the link.</p>' : '') + '</div>';
      if (canPaste) form.querySelector('#pasteBox').open = true;
      btn.disabled = false; btn.textContent = 'Analyse this source';
    }
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> ' + (pasted ? 'Checking the text…' : 'Reading the page…'); msg.innerHTML = '';
    var input = { url: url, question: p.question, need: p.need, pastedText: pasted || undefined };
    if (pasted) { // pasted text is analysed on this device; nothing is sent anywhere
      window.SourceCheckEngine.analysePasted(input).then(done, function (e) { failed(e && e.code ? e : { message: 'The text could not be analysed.' }); });
      return;
    }
    if (!CFG.reader) { failed({ code: 'NO_READER', message: 'This site cannot read links by itself yet. Open the page, copy the article text, and paste it in the box below the link.' }); return; }
    // the reader fetches the pages; the analysis runs on this device
    window.SourceCheckEngine.analyseLink(input, CFG.reader).then(done, function (e) { failed(e && e.code ? e : { code: 'SERVER', message: 'The page could not be analysed.' }); });
  }

  // ---------- events ----------
  function current() { var r = route(); return r.name === 'source' ? findSource(r.id) : null; }
  function refreshCite() { var hit = current(); if (hit) document.getElementById('citeBlock').innerHTML = citeBlock(hit.src, hit.proj.style || 'mla'); }
  // The double-check prompt: nothing is copied until the student confirms they compared it with the page.
  function confirmCite(styleName, after) {
    var dlg = document.getElementById('citeCheck'), tick = document.getElementById('ccTick'), go = document.getElementById('ccGo');
    document.getElementById('ccStyle').textContent = styleName;
    tick.checked = false; go.disabled = true;
    tick.onchange = function () { go.disabled = !tick.checked; };
    dlg.onclose = function () { if (dlg.returnValue === 'ok' && tick.checked) after(); dlg.returnValue = ''; };
    if (dlg.showModal) dlg.showModal(); else if (window.confirm('This citation was built by software and can be wrong. Have you compared the author, title, date and link with the page?')) after();
  }
  function copyRich(html, okMsg) {
    var text = Cite.plain(html.replace(/<\/(p|li)>/g, '\n\n')).trim();
    function done() { toast(okMsg); }
    function fallback() { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copy did not work. Select the text and copy it yourself.'); } ta.remove(); }
    try {
      if (navigator.clipboard && window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]).then(done, fallback);
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  view.addEventListener('submit', function (e) { if (e.target.id === 'checkForm') { e.preventDefault(); analyse(e.target, e.target.dataset.replace); } });

  view.addEventListener('input', function (e) {
    var t = e.target, hit = current();
    if (t.id === 'question') { project().question = t.value; save(); return; }
    if (t.dataset.profile) { state.profile[t.dataset.profile] = t.value; save(); return; }
    if (!hit) return;
    var src = hit.src;
    if (t.dataset.note) {
      src.notes[t.dataset.note] = t.value; save();
      var pr = view.querySelector('[data-noteprint="' + t.dataset.note + '"]'); if (pr) pr.textContent = t.value || '(not answered)';
      var j = judged(src); document.getElementById('jdone').textContent = j.done; document.getElementById('jbar').style.width = (j.total ? Math.round(100 * j.done / j.total) : 0) + '%';
    } else if (t.id === 'reason') { src.decision.reason = t.value; document.getElementById('reasonPrint').textContent = t.value || '(no reason given)'; save(); }
    else if (t.dataset.cite) { src.cite[t.dataset.cite] = t.value; src.cite.checked = ''; save(); refreshCite(); }
    else if (t.dataset.citedate) { var d = parseDateStr(t.value); if (d || !t.value.trim()) { src.cite[t.dataset.citedate] = d; src.cite.checked = ''; save(); refreshCite(); t.style.borderColor = ''; } else t.style.borderColor = 'var(--missing)'; }
    else if (t.dataset.author != null) { src.cite.authors[+t.dataset.author].name = t.value; src.cite.checked = ''; save(); refreshCite(); }
  });

  view.addEventListener('change', function (e) {
    var t = e.target, hit = current();
    if (t.id === 'proj') { state.current = t.value; save(); render(); return; }
    if (t.id === 'need') { project().need = t.value; save(); return; }
    if (t.id === 'annot') { project().annotated = t.checked; save(); render(); return; }
    if (!hit) return;
    if (t.name === 'decision') { hit.src.decision.choice = t.value; save(); }
    else if (t.dataset.org != null) { hit.src.cite.authors[+t.dataset.org].org = t.checked; save(); refreshCite(); }
    else if (t.id === 'c-incl') { hit.src.cite.includeAccessed = t.checked; save(); refreshCite(); }
    else if (t.id === 'c-chg') { hit.src.cite.changes = t.checked; save(); refreshCite(); }
  });

  view.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act],[data-style],[data-bibstyle],[data-jump]'); if (!t) return;
    var hit = current(), p = project();
    if (t.dataset.jump) { e.preventDefault(); var sec = document.getElementById('sec-' + t.dataset.jump); sec.open = true; sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (t.dataset.style && hit) { hit.proj.style = t.dataset.style; save(); refreshCite(); return; }
    if (t.dataset.bibstyle) { p.style = t.dataset.bibstyle; save(); render(); return; }
    var act = t.dataset.act;
    if (act === 'new-project') { var n = prompt('Name of the new project (for example, your essay topic):'); if (n && n.trim()) { var np = { id: uid(), name: n.trim().slice(0, 60), question: '', need: 'medium', style: p.style || 'mla', sources: [] }; state.projects.unshift(np); state.current = np.id; save(); render(); } }
    else if (act === 'rename-project') { var rn = prompt('Project name:', p.name); if (rn && rn.trim()) { p.name = rn.trim().slice(0, 60); save(); render(); } }
    else if (act === 'delete-project') { if (confirm('Delete “' + p.name + '” and its ' + p.sources.length + ' source(s) from this device? This cannot be undone.')) { state.projects = state.projects.filter(function (x) { return x !== p; }); state = (save(), load()); save(); render(); } }
    else if (act === 'print') { view.querySelectorAll('details').forEach(function (d) { if (d.classList.contains('sec')) d.open = true; }); window.print(); }
    else if (act === 'expand') { view.querySelectorAll('details.sec').forEach(function (d) { d.open = true; }); }
    else if (act === 'copy-bib') { var bibHtml = Array.prototype.map.call(document.querySelectorAll('#bibList > li'), function (li) { return '<p>' + li.innerHTML.replace(/<p class="annot">/g, '<br>').replace(/<\/p>/g, '') + '</p>'; }).join(''); confirmCite(Cite.STYLES[p.style || 'mla'], function () { var now = new Date().toISOString(); p.sources.forEach(function (x) { if (x.decision.choice !== 'no' && !x.cite.checked) x.cite.checked = now; }); save(); copyRich(bibHtml, 'Bibliography copied.'); }); }
    else if (!hit) return;
    else if (act === 'copy-cite') confirmCite(Cite.STYLES[hit.proj.style || 'mla'], function () { hit.src.cite.checked = new Date().toISOString(); save(); refreshCite(); copyRich('<p>' + Cite.format(hit.proj.style || 'mla', citeOf(hit.src)).html + '</p>', 'Citation copied.'); });
    else if (act === 'copy-intext') copyRich(Cite.format(hit.proj.style || 'mla', citeOf(hit.src)).inText, 'Copied.');
    else if (act === 'add-author') { hit.src.cite.authors.push({ name: '', org: false }); save(); reEdit(); }
    else if (act === 'del-author') { hit.src.cite.authors.splice(+t.dataset.i, 1); save(); reEdit(); }
    else if (act === 'delete-source') { if (confirm('Delete this source and your notes from this device?')) { hit.proj.sources = hit.proj.sources.filter(function (s) { return s !== hit.src; }); save(); location.hash = '#/sources'; } }
    else if (act === 'recheck') { state.current = hit.proj.id; save(); location.hash = '#/check'; setTimeout(function () { render({ url: hit.src.result.url }); var f = document.getElementById('checkForm'); f.dataset.replace = hit.src.id; f.querySelector('#goBtn').textContent = 'Check again (keeps your notes)'; }, 0); }
    else if (act === 'send') { window.parent.postMessage({ type: 'owlcrest:source-check:report', version: 1, report: exportReport(hit) }, '*'); toast('Report sent to Summitide.'); }
  });
  function reEdit() { var hit = current(); var old = document.getElementById('citeEdit'); var tmp = document.createElement('div'); tmp.innerHTML = citeEditor(hit.src); var fresh = tmp.firstChild; fresh.open = true; old.replaceWith(fresh); refreshCite(); }

  // What OwlCrest receives when the app runs inside it (see README, "Running alongside OwlCrest").
  function exportReport(hit) {
    var s = hit.src, c = citeOf(s);
    return { student: state.profile, project: hit.proj.name, question: hit.proj.question, url: s.result.finalUrl, title: s.cite.title, checkedAt: s.result.analysedAt,
      flags: s.result.criteria.map(function (x) { return { id: x.id, letter: x.letter, question: x.q, flag: x.flag, summary: x.summary, studentNote: s.notes[x.id] || '' }; }),
      decision: s.decision, citationChecked: !!s.cite.checked, citations: { mla: Cite.plain(Cite.mla(c).html), apa: Cite.plain(Cite.apa(c).html), chicago: Cite.plain(Cite.chicago(c).html) } };
  }

  // ---------- start-up ----------
  if (EMBED) document.body.classList.add('embed');
  document.getElementById('copyright').textContent = '© 2026 ' + (CFG.owner || 'Jon Resendes') + '. All rights reserved.';
  var cr = document.getElementById('craapCredit'); if (cr) cr.innerHTML = CRAAP_CREDIT;
  if (params.get('project')) { var want = params.get('project').slice(0, 60), ex = state.projects.find(function (p) { return p.name === want; }); if (!ex) { ex = { id: uid(), name: want, question: '', need: 'medium', style: 'mla', sources: [] }; state.projects.unshift(ex); } state.current = ex.id; }
  if (params.get('question')) project().question = params.get('question').slice(0, 500);
  if (params.get('student')) state.profile.name = params.get('student').slice(0, 80);
  if (params.get('class')) state.profile.cls = params.get('class').slice(0, 80);
  save();
  if (CFG.owlcrestUrl && !EMBED) { var back = document.createElement('a'); back.href = CFG.owlcrestUrl; back.textContent = 'Back to Summitide'; back.className = 'btn ghost small'; document.querySelector('.top').insertBefore(back, document.getElementById('installBtn')); }

  var deferred = null, installBtn = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; if (!EMBED) installBtn.hidden = false; });
  installBtn.addEventListener('click', function () { if (deferred) { deferred.prompt(); deferred = null; installBtn.hidden = true; } });
  var iOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
  if (iOS && !EMBED) { installBtn.hidden = false; installBtn.addEventListener('click', function () { toast('In Safari, tap Share, then “Add to Home Screen”.'); }); }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});

  render({ url: params.get('url') || '' });
})();

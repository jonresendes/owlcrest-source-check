'use strict';
// Citation format tests. Each expected string is written out by hand from the pattern the style
// guide gives for a page on a website (templates checked 2026-11-28):
//   APA 7: apastyle.apa.org "Webpage on a website references" and "Missing reference information"
//   MLA 9: MLA Handbook 9th ed. pattern as given by Purdue OWL and university library guides
//   Chicago 17 notes-bibliography: Purdue OWL "Web Sources" and university library guides
const assert = require('assert');
const C = require('../../site/cite.js');
const p = (style, s) => C.plain(C.format(style, s).html);
const it = (style, s) => C.plain(C.format(style, s).inText);
let n = 0;
const t = (name, fn) => { try { fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n' + e.message); process.exitCode = 1; } };

const one = { authors: [{ name: 'Amara Okafor' }], title: 'How Microplastics Reach the Great Lakes', site: 'Lakeshore Science Review', publisher: 'Lakeshore Science Review', published: { y: 2025, m: 3, d: 14 }, url: 'https://www.lakeshore.example/microplastics', accessed: { y: 2026, m: 11, d: 28 } };
const two = { ...one, authors: [{ name: 'Amara Okafor' }, { name: 'Jean-Luc de la Cruz' }] };
const three = { ...one, authors: [{ name: 'Amara Okafor' }, { name: 'Wei Chen' }, { name: 'Dr. Priya N. Singh, PhD' }] };
const org = { authors: [{ name: 'Health Canada', org: true }], title: 'Water Quality in Canada', site: 'Government of Canada', published: { y: 2024, m: 6, d: null }, url: 'https://www.canada.ca/water', accessed: { y: 2026, m: 11, d: 28 } };
const none = { authors: [], title: 'Is Tap Water Safe?', site: 'PureFlow', url: 'https://pureflow.example/tap', accessed: { y: 2026, m: 11, d: 28 } };

t('MLA one author (access date left off when the page is dated)', () => assert.strictEqual(p('mla', one), 'Okafor, Amara. “How Microplastics Reach the Great Lakes.” Lakeshore Science Review, 14 Mar. 2025, www.lakeshore.example/microplastics.'));
t('MLA with access date when asked for', () => assert.strictEqual(p('mla', { ...one, includeAccessed: true }), 'Okafor, Amara. “How Microplastics Reach the Great Lakes.” Lakeshore Science Review, 14 Mar. 2025, www.lakeshore.example/microplastics. Accessed 28 Nov. 2026.'));
t('MLA access date can be switched off for an undated page', () => assert.strictEqual(p('mla', { ...none, includeAccessed: false }), '“Is Tap Water Safe?” PureFlow, pureflow.example/tap.'));
t('MLA publisher shown only when different from the site', () => assert.strictEqual(p('mla', { ...one, publisher: 'Lakeshore Media Group' }), 'Okafor, Amara. “How Microplastics Reach the Great Lakes.” Lakeshore Science Review, Lakeshore Media Group, 14 Mar. 2025, www.lakeshore.example/microplastics.'));
t('MLA organisation that is also the site: starts with the title', () => assert.strictEqual(p('mla', { ...org, authors: [{ name: 'Government of Canada', org: true }] }), '“Water Quality in Canada.” Government of Canada, June 2024, www.canada.ca/water.'));
t('MLA months: May, June, July written in full; Sept. abbreviated', () => { assert.ok(p('mla', { ...one, published: { y: 2024, m: 5, d: 2 } }).includes(', 2 May 2024,')); assert.ok(p('mla', { ...one, published: { y: 2024, m: 9, d: 30 } }).includes(', 30 Sept. 2024,')); });
t('MLA two authors, particle surname', () => assert.ok(p('mla', two).startsWith('Okafor, Amara, and Jean-Luc de la Cruz. “')));
t('MLA three authors uses et al.', () => assert.ok(p('mla', three).startsWith('Okafor, Amara, et al. “How')));
t('MLA no author starts with the title; undated page gets an access date; no extra period after ?', () => assert.strictEqual(p('mla', none), '“Is Tap Water Safe?” PureFlow, pureflow.example/tap. Accessed 28 Nov. 2026.'));
t('MLA in-text', () => { assert.strictEqual(it('mla', one), '(Okafor)'); assert.strictEqual(it('mla', two), '(Okafor and de la Cruz)'); assert.strictEqual(it('mla', three), '(Okafor et al.)'); assert.strictEqual(it('mla', none), '(“Is Tap Water Safe?”)'); });

t('APA one author', () => assert.strictEqual(p('apa', one), 'Okafor, A. (2025, March 14). How Microplastics Reach the Great Lakes. Lakeshore Science Review. https://www.lakeshore.example/microplastics'));
t('APA two authors, hyphenated initials', () => assert.ok(p('apa', two).startsWith('Okafor, A., & de la Cruz, J.-L. (2025, March 14).')));
t('APA three authors, titles and degrees stripped', () => assert.ok(p('apa', three).startsWith('Okafor, A., Chen, W., & Singh, P. N. (2025, March 14).')));
t('APA organisation author, month only', () => assert.strictEqual(p('apa', org), 'Health Canada. (2024, June). Water Quality in Canada. Government of Canada. https://www.canada.ca/water'));
t('APA no author, no date: title moves to the front, (n.d.)', () => assert.strictEqual(p('apa', none), 'Is Tap Water Safe? (n.d.). PureFlow. https://pureflow.example/tap'));
t('APA retrieval date only for pages designed to change', () => assert.strictEqual(p('apa', { ...org, authors: [{ name: 'Government of Canada', org: true }], published: null, changes: true }), 'Government of Canada. (n.d.). Water Quality in Canada. Retrieved November 28, 2026, from https://www.canada.ca/water'));
t('APA title is italic, site name is not', () => { const h = C.apa(one).html; assert.ok(h.includes('<i>How Microplastics Reach the Great Lakes.</i>')); assert.ok(!h.includes('<i>Lakeshore')); });
t('APA 21 authors are cut to 20', () => assert.strictEqual((p('apa', { ...one, authors: Array.from({ length: 21 }, (_, i) => ({ name: 'Ann Author' + i })) }).match(/Author\d+,/g) || []).length, 20));
t('APA in-text', () => { assert.strictEqual(it('apa', one), '(Okafor, 2025)'); assert.strictEqual(it('apa', two), '(Okafor & de la Cruz, 2025)'); assert.strictEqual(it('apa', three), '(Okafor et al., 2025)'); assert.strictEqual(it('apa', org), '(Health Canada, 2024)'); assert.strictEqual(it('apa', none), '(Is Tap Water Safe?, n.d.)'); });
t('APA omits site name when it is the author', () => assert.strictEqual(p('apa', { ...org, authors: [{ name: 'Government of Canada', org: true }] }), 'Government of Canada. (2024, June). Water Quality in Canada. https://www.canada.ca/water'));

t('Chicago bibliography, one author', () => assert.strictEqual(p('chicago', one), 'Okafor, Amara. “How Microplastics Reach the Great Lakes.” Lakeshore Science Review. March 14, 2025. https://www.lakeshore.example/microplastics.'));
t('Chicago three authors', () => assert.ok(p('chicago', three).startsWith('Okafor, Amara, Wei Chen, and Priya N. Singh. “')));
t('Chicago no author starts with site, uses access date', () => assert.strictEqual(p('chicago', none), 'PureFlow. “Is Tap Water Safe?” Accessed November 28, 2026. https://pureflow.example/tap.'));
t('Chicago publishing organisation follows the site name, in both forms', () => { const x = { ...one, publisher: 'Lakeshore Media Group' }; assert.strictEqual(p('chicago', x), 'Okafor, Amara. “How Microplastics Reach the Great Lakes.” Lakeshore Science Review. Lakeshore Media Group. March 14, 2025. https://www.lakeshore.example/microplastics.'); assert.strictEqual(it('chicago', x), 'Amara Okafor, “How Microplastics Reach the Great Lakes,” Lakeshore Science Review, Lakeshore Media Group, March 14, 2025, https://www.lakeshore.example/microplastics.'); });
t('Chicago revision date says "Last modified" (lower case in a note)', () => { const x = { ...one, published: null, modified: { y: 2026, m: 1, d: 20 } }; assert.ok(p('chicago', x).includes('Lakeshore Science Review. Last modified January 20, 2026. https://')); assert.ok(it('chicago', x).includes('Lakeshore Science Review, last modified January 20, 2026, https://')); });
t('Chicago footnote with no author and no date', () => assert.strictEqual(it('chicago', none), '“Is Tap Water Safe?,” PureFlow, accessed November 28, 2026, https://pureflow.example/tap.'));
t('Chicago site name is not italic; MLA site name is', () => { assert.ok(!/<i>/.test(C.chicago(one).html)); assert.ok(C.mla(one).html.includes('<i>Lakeshore Science Review</i>')); });
t('Chicago footnote', () => assert.strictEqual(it('chicago', one), 'Amara Okafor, “How Microplastics Reach the Great Lakes,” Lakeshore Science Review, March 14, 2025, https://www.lakeshore.example/microplastics.'));

t('name splitting', () => { assert.deepStrictEqual(C.splitName('Martin Luther King Jr.'), { last: 'King', first: 'Martin Luther', suffix: 'Jr.' }); assert.deepStrictEqual(C.splitName('Atwood, Margaret'), { last: 'Atwood', first: 'Margaret', suffix: '' }); assert.strictEqual(C.splitName('Ludwig van Beethoven').last, 'van Beethoven'); });
t('HTML is escaped', () => assert.ok(!/<script/.test(C.format('mla', { ...one, title: '<script>alert(1)</script>' }).html)));
t('warnings flag missing author and date', () => { const w = C.warnings(none).join(' '); assert.match(w, /No author/); assert.match(w, /No date/); });
t('bibliography sort ignores quotes and "The"', () => assert.ok(C.sortKey('mla', none) < C.sortKey('mla', one)));
console.log(`\n${n} citation checks passed${process.exitCode ? ', some FAILED' : ''}`);

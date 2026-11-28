'use strict';
// Careful page fetching that runs anywhere fetch() exists (Node 18+, Cloudflare Workers).
// The caller supplies guard(url): it must throw for addresses that should not be fetched.

const UA = 'OwlCrestSourceCheck/1.1 (educational source-evaluation tool for students)';

class FetchError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function isPrivateIp(ip) {
  const v4 = String(ip).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = +v4[1], b = +v4[2];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = String(ip).toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
}

// Checks that need no DNS: scheme, port, credentials, literal private addresses, local names.
function basicGuard(u) {
  if (!/^https?:$/.test(u.protocol)) throw new FetchError('BAD_URL', 'Only http and https web addresses can be checked.');
  if (u.port && u.port !== '80' && u.port !== '443') throw new FetchError('BAD_URL', 'That address uses an unusual port, so it was not checked.');
  if (u.username || u.password) throw new FetchError('BAD_URL', 'Addresses with a username or password in them are not checked.');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isIp = /^[\d.]+$/.test(host) || host.includes(':');
  if ((isIp && isPrivateIp(host)) || host === 'localhost' || /\.(local|localhost|internal|lan|home|corp|intranet)$/.test(host) || !host.includes('.') && !isIp)
    throw new FetchError('BAD_URL', 'That address points to a private network, so it was not checked.');
  return host;
}

function concat(chunks, size) { const out = new Uint8Array(size); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out; }

function makeFetcher(guard) {
  async function get(url, { timeout = 6000, max = 1500000, method = 'GET' } = {}) {
    let u = new URL(url);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      for (let hop = 0; hop < 6; hop++) {
        await guard(u);
        const res = await fetch(u.href, {
          method, redirect: 'manual', signal: ctl.signal,
          headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5', 'accept-language': 'en-CA,en;q=0.9' },
        });
        if ([301, 302, 303, 307, 308].includes(res.status)) {
          const loc = res.headers.get('location');
          if (res.body) res.body.cancel().catch(() => {});
          if (!loc) return { status: res.status, url: u.href, headers: res.headers, body: '', type: '' };
          u = new URL(loc, u);
          continue;
        }
        const type = (res.headers.get('content-type') || '').toLowerCase();
        let body = '';
        if (method !== 'HEAD' && res.body && (/^(text\/|application\/(xhtml|xml))/.test(type) || !type)) {
          const reader = res.body.getReader();
          const chunks = []; let size = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value); size += value.length;
            if (size > max) { reader.cancel().catch(() => {}); break; }
          }
          const buf = concat(chunks, size);
          const head = new TextDecoder('latin1').decode(buf.subarray(0, 2048));
          const cs = (type.match(/charset=([\w-]+)/) || [])[1] || (head.match(/charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
          try { body = new TextDecoder(cs).decode(buf); } catch (e) { body = new TextDecoder('utf-8').decode(buf); }
        } else if (res.body) res.body.cancel().catch(() => {});
        return { status: res.status, url: u.href, headers: res.headers, body, type };
      }
      throw new FetchError('REDIRECTS', 'That link redirects too many times to follow.');
    } catch (e) {
      if (e instanceof FetchError) throw e;
      if (e && e.name === 'AbortError') throw new FetchError('TIMEOUT', 'The website took too long to respond.');
      throw new FetchError('UNREACHABLE', 'The website could not be reached.');
    } finally { clearTimeout(timer); }
  }

  // Minimal robots.txt check: honours Disallow/Allow for "*" and for this tool's own name.
  async function robotsAllows(url) {
    const u = new URL(url);
    let txt;
    try {
      const r = await get(u.origin + '/robots.txt', { timeout: 2500, max: 200000 });
      if (r.status !== 200 || /<html/i.test(r.body.slice(0, 500))) return true;
      txt = r.body;
    } catch (e) { return true; }
    const groups = { '*': [], own: [] }; let cur = [];
    let lastWasAgent = false;
    for (const raw of txt.split(/\r?\n/)) {
      const line = raw.replace(/#.*/, '').trim();
      const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
      if (!m) continue;
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'user-agent') {
        if (!lastWasAgent) cur = [];
        const a = v.toLowerCase();
        if (a === '*') cur.push('*'); else if (a && 'owlcrestsourcecheck'.includes(a)) cur.push('own');
        lastWasAgent = true;
      } else if (k === 'allow' || k === 'disallow') {
        lastWasAgent = false;
        cur.forEach((g) => groups[g].push({ allow: k === 'allow', path: v }));
      } else lastWasAgent = false;
    }
    const rules = groups.own.length ? groups.own : groups['*'];
    const target = u.pathname + u.search;
    let best = null;
    for (const r of rules) {
      if (!r.path) continue;
      const re = new RegExp('^' + r.path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$'));
      if (re.test(target) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
    }
    return !best || best.allow;
  }

  // Are the page's links still working? Returns one result per link.
  async function checkLinks(urls, { timeout = 4000 } = {}) {
    return Promise.all(urls.map(async (href) => {
      try {
        let r = await get(href, { timeout, method: 'HEAD' });
        if ([403, 405, 400, 501].includes(r.status)) r = await get(href, { timeout, max: 20000 }).catch(() => r);
        if (r.status >= 200 && r.status < 400) return { href, state: 'ok', status: r.status };
        if ([401, 403, 405, 429, 999].includes(r.status)) return { href, state: 'blocked', status: r.status };
        return { href, state: 'broken', status: r.status };
      } catch (e) {
        return { href, state: e.code === 'NOT_FOUND' ? 'broken' : 'unknown', status: 0 };
      }
    }));
  }
  return { get, robotsAllows, checkLinks };
}

module.exports = { makeFetcher, basicGuard, FetchError, isPrivateIp, UA };

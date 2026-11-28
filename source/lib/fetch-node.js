'use strict';
// Node-only address guard: also resolves the name and refuses private network addresses.
const dns = require('dns').promises;
const { makeFetcher, basicGuard, FetchError, isPrivateIp } = require('./fetcher');
const ALLOW_PRIVATE = process.env.ALLOW_PRIVATE === '1'; // local testing only

async function guard(u) {
  if (ALLOW_PRIVATE) { if (!/^https?:$/.test(u.protocol)) throw new FetchError('BAD_URL', 'Only http and https web addresses can be checked.'); return; }
  const host = basicGuard(u);
  if (/^[\d.]+$/.test(host) || host.includes(':')) return;
  let addrs;
  try { addrs = await dns.lookup(host, { all: true }); } catch (e) { throw new FetchError('NOT_FOUND', 'That website address could not be found. Check the spelling of the link.'); }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new FetchError('BAD_URL', 'That address points to a private network, so it was not checked.');
}
module.exports = makeFetcher(guard);

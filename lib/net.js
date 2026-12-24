'use strict';
/** Helpers for telling visitors' networks apart without exposing full IP addresses. */
const crypto = require('node:crypto');
const store = require('./store');
const SALT = process.env.NET_SALT || 'neon-nexus-network-tag';
const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim().replace(/^::ffff:/, '');
const netTag = ip => 'NET-' + crypto.createHash('sha256').update(SALT + '|' + ip).digest('hex').slice(0, 6).toUpperCase();
// The same for everyone on one Wi-Fi. A home shares one IPv4 address, or the first half of an IPv6 one; addresses inside a home are all 'home'.
function wifi(ip) {
  if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^(::1$|f[cd]|fe80)/i.test(ip)) return netTag('home');
  if (!ip.includes(':')) return netTag(ip);
  const [a, b] = ip.split('::'), left = a.split(':').filter(Boolean), right = b === undefined ? [] : b.split(':').filter(Boolean);
  return netTag([...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).map(h => parseInt(h, 16).toString(16)).join(':'));
}
// e.g. 81.2.69.160 -> 81.2.•.•  and  2a00:23c6:1234:... -> 2a00:23c6:…
function partialIp(ip) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.split('.').slice(0, 2).join('.') + '.•.•';
  if (ip.includes(':')) return ip.split(':').slice(0, 2).join(':') + ':…';
  return ip ? '•' : '';
}
async function banFor(req, name) {
  const tag = netTag(clientIp(req));
  const b = await store.get('ban:net:' + tag);
  if (b && (!b.until || b.until > Date.now())) return b;
  if (name) { const u = await store.get('ban:user:' + String(name).toLowerCase()); if (u && (!u.until || u.until > Date.now())) return u; }
  return null;
}
module.exports = { clientIp, netTag, wifi, partialIp, banFor };

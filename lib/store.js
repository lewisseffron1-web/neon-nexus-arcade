'use strict';
/**
 * Small key/value store used for accounts, saves, leaderboards and Radar answer counts.
 * - With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set, data lives in Upstash Redis
 *   (free tier) and survives restarts and redeploys.
 * - Otherwise it is kept in memory and written to data/store.json. On Render's free plan that
 *   file is wiped on every redeploy, so set up Upstash for anything you want to keep.
 */
const fs = require('node:fs');
const path = require('node:path');
const host = require('./host');

const URL_ = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const useRedis = !!(URL_ && TOKEN && /^https:\/\//.test(URL_));

async function redis(cmd) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd.map(String)), signal: ctl.signal });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    return j.result;
  } finally { clearTimeout(timer); }
}

// ---------- file-backed fallback ----------
const FILE = process.env.STORE_FILE || path.join(__dirname, '..', 'data', 'store.json'); // tests use their own file
let mem = { kv: {}, exp: {}, hash: {}, zset: {} };
let dirty = false;
// On Cloudflare the data lives in the Durable Object's own storage instead of a file:
// attach() loads it once, and every change is written through, one record per key.
let backend = null;
const record = k => (k in mem.kv || k in mem.hash || k in mem.zset) ? { v: mem.kv[k], e: mem.exp[k], h: mem.hash[k], z: mem.zset[k] } : null;
if (!useRedis && host.platform === 'node') {
  try { mem = { ...mem, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
  const flush = () => {
    if (!dirty) return;
    dirty = false;
    try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(mem)); fs.renameSync(FILE + '.tmp', FILE); } catch {}
  };
  host.every(3000, flush);
  process.on('exit', flush);
}
const touch = k => { dirty = true; if (backend && k != null) backend.save(k, record(k)); };
function expired(k) { const e = mem.exp[k]; if (e && e < Date.now()) { delete mem.kv[k]; delete mem.exp[k]; delete mem.hash[k]; delete mem.zset[k]; touch(k); return true; } return false; }

const store = {
  mode: useRedis ? 'redis' : 'file',
  dir: path.dirname(FILE),
  useRedis,
  // records: iterable of [key, { v, e, h, z }]; save(key, record|null) persists one key
  attach(records, save) {
    for (const [k, r] of records) {
      if (!r) continue;
      if (r.v !== undefined) mem.kv[k] = r.v;
      if (r.e) mem.exp[k] = r.e;
      if (r.h) mem.hash[k] = r.h;
      if (r.z) mem.zset[k] = r.z;
    }
    backend = { save }; this.mode = 'durable-object';
  },
  // everything, for copying data from one host to another
  dump() { return mem; },
  async get(k) {
    if (useRedis) { const v = await redis(['GET', k]); return v == null ? null : JSON.parse(v); }
    expired(k); return k in mem.kv ? mem.kv[k] : null;
  },
  async set(k, v, ttlSec) {
    if (useRedis) return redis(ttlSec ? ['SET', k, JSON.stringify(v), 'EX', ttlSec] : ['SET', k, JSON.stringify(v)]);
    mem.kv[k] = v; if (ttlSec) mem.exp[k] = Date.now() + ttlSec * 1000; else delete mem.exp[k]; touch(k);
  },
  // set only if the key doesn't exist yet; returns true when it was set
  async setNew(k, v) {
    if (useRedis) return (await redis(['SET', k, JSON.stringify(v), 'NX'])) === 'OK';
    expired(k); if (k in mem.kv) return false; mem.kv[k] = v; touch(k); return true;
  },
  async del(k) {
    if (useRedis) return redis(['DEL', k]);
    delete mem.kv[k]; delete mem.exp[k]; delete mem.hash[k]; delete mem.zset[k]; touch(k);
  },
  async expire(k, ttlSec) {
    if (useRedis) return redis(['EXPIRE', k, ttlSec]);
    mem.exp[k] = Date.now() + ttlSec * 1000; touch(k);
  },
  async hincr(k, field, n = 1) {
    if (useRedis) return Number(await redis(['HINCRBY', k, field, n]));
    expired(k); const h = mem.hash[k] || (mem.hash[k] = {}); h[field] = (h[field] || 0) + n; touch(k); return h[field];
  },
  async hgetall(k) {
    if (useRedis) { const arr = await redis(['HGETALL', k]) || []; const o = {}; for (let i = 0; i < arr.length; i += 2) o[arr[i]] = Number(arr[i + 1]); return o; }
    expired(k); return { ...(mem.hash[k] || {}) };
  },
  // sorted sets: keep each member's best score (higher is better)
  async zbest(k, member, score) {
    if (useRedis) return redis(['ZADD', k, 'GT', score, member]);
    expired(k); const z = mem.zset[k] || (mem.zset[k] = {}); if (!(member in z) || score > z[member]) { z[member] = score; touch(k); }
  },
  async ztop(k, n) {
    if (useRedis) { const arr = await redis(['ZRANGE', k, 0, n - 1, 'REV', 'WITHSCORES']) || []; const out = []; for (let i = 0; i < arr.length; i += 2) out.push([arr[i], Number(arr[i + 1])]); return out; }
    expired(k); return Object.entries(mem.zset[k] || {}).sort((a, b) => b[1] - a[1]).slice(0, n);
  },
  async zrank(k, member) {
    if (useRedis) { const s = await redis(['ZSCORE', k, member]); return s == null ? null : { rank: Number(await redis(['ZCOUNT', k, '(' + s, '+inf'])) + 1, score: Number(s) }; }
    expired(k); const z = mem.zset[k] || {}; if (!(member in z)) return null;
    const s = z[member]; return { rank: Object.values(z).filter(v => v > s).length + 1, score: s };
  },
  async zrem(k, member) {
    if (useRedis) return redis(['ZREM', k, member]);
    expired(k); const z = mem.zset[k]; if (z && member in z) { delete z[member]; touch(k); }
  },
  async zcount(k) {
    if (useRedis) return Number(await redis(['ZCARD', k]));
    expired(k); return Object.keys(mem.zset[k] || {}).length;
  }
};
module.exports = store;

'use strict';
/** Starts the real server on a spare port with an empty store, and gives out signed-in test players. */
const os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), fs = require('node:fs');
process.env.STORE_FILE = process.env.STORE_FILE || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-arcade-')), 'store.json');
process.env.PORT = process.env.PORT || String(20000 + crypto.randomInt(12000));
process.env.PARTY_SPEED = process.env.PARTY_SPEED || '10';
process.env.HOST = '127.0.0.1';
require('../server.js');
const store = require('../lib/store');
const BASE = 'http://127.0.0.1:' + process.env.PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function user(name) {
  const token = crypto.randomBytes(32).toString('hex');
  await store.set('user:' + name.toLowerCase(), { name, salt: 'x', hash: 'x', created: Date.now() });
  await store.set('session:' + token, name, 86400);
  return { name, token };
}
async function call(u, path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(u ? { Authorization: 'Bearer ' + u.token } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
}
// one person in a party: `p.view` is their latest view of the game, `p.party` the lobby, `p.fx` instant messages
async function member(u, code) {
  const j = await call(u, code ? '/api/party/join' : '/api/party/create', { code, avatar: '🦊', color: 0, level: 3 });
  if (!j.ok) throw new Error(j.error);
  const ctl = new AbortController();
  const p = { ...j, name: u.name, view: null, game: null, fx: [], chat: [], out: null, close: () => ctl.abort(), act: (t, b = {}) => call(u, '/api/party/act', { code: j.code, token: j.token, t, ...b }), play: d => p.act('g', { d }) };
  const res = await fetch(`${BASE}/api/party/events?code=${j.code}&token=${j.token}`, { signal: ctl.signal });
  (async () => {
    let buf = ''; const dec = new TextDecoder();
    try {
      for await (const chunk of res.body) {
        buf += dec.decode(chunk, { stream: true });
        let i; while ((i = buf.indexOf('\n\n')) >= 0) {
          const m = buf.slice(0, i).match(/^event: (\w+)\ndata: ([\s\S]*)$/); buf = buf.slice(i + 2);
          if (!m) continue; const d = JSON.parse(m[2]);
          if (m[1] === 'party') p.party = d; else if (m[1] === 'game') { p.game = d; p.view = d.view; } else if (m[1] === 'fx') p.fx.push(d); else if (m[1] === 'chat') p.chat.push(d); else if (m[1] === 'out') p.out = d;
        }
      }
    } catch {}
  })();
  return p;
}
async function until(fn, ms = 5000, what = 'condition') { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error('Timed out waiting for ' + what); await sleep(15); } }
async function party(n) { const names = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy']; const ps = []; for (let i = 0; i < n; i++) ps.push(await member(await user(names[i]), ps[0] && ps[0].code)); await until(() => ps.every(p => p.party && p.party.members.length === n)); return ps; }
module.exports = { BASE, store, user, call, member, party, until, sleep };

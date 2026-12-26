'use strict';
/** A real server of its own, in its own process, that a test can kill without warning and start again. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { sleep } = require('./helper');

const session = name => Buffer.from(name).toString('hex').padEnd(64, '0');
async function site(t, env = {}, people = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-restart-')), port = String(20000 + crypto.randomInt(12000)), base = 'http://127.0.0.1:' + port;
  const s = { dir, base, rooms: path.join(dir, 'rooms'), child: null, log: '' };
  if (people.length) fs.writeFileSync(path.join(dir, 'store.json'), JSON.stringify({ kv: Object.fromEntries(people.flatMap(n => [['user:' + n.toLowerCase(), { name: n, salt: 'x', hash: 'x', created: 1 }], ['session:' + session(n), n]])) }));
  s.start = async (more = {}) => {
    const c = s.child = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PORT: port, STORE_FILE: path.join(dir, 'store.json'), PARTY_SPEED: '1', ...env, ...more } });
    for (const o of [c.stdout, c.stderr]) o.on('data', d => { s.log += d; });
    for (let i = 0; ; i++) { try { if ((await fetch(base + '/healthz')).ok) return; } catch {} if (i > 200) throw new Error('no server: ' + s.log); await sleep(25); }
  };
  s.kill = () => new Promise(r => { if (s.child.exitCode !== null || s.child.signalCode) return r(); s.child.once('exit', r); s.child.kill('SIGKILL'); });
  s.again = async more => { await s.kill(); await s.start(more); };
  s.post = async (p, body, who) => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: 'Bearer ' + session(who) } : {}) }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  // an events stream: `on[name]` is the list of what arrived
  s.listen = async p => {
    const ctl = new AbortController(), res = await fetch(base + p, { signal: ctl.signal }), on = {};
    if (!res.ok) { const j = await res.json(); return { status: res.status, ...j }; }
    (async () => { let buf = ''; const dec = new TextDecoder(); try { for await (const c of res.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = buf.slice(0, i).match(/event: (\w+)\ndata: ([\s\S]*)$/); buf = buf.slice(i + 2); if (m) (on[m[1]] = on[m[1]] || []).push(JSON.parse(m[2])); } } } catch {} })();
    return { status: 200, on, last: n => on[n] && on[n].at(-1), close: () => ctl.abort() };
  };
  t.after(async () => { await s.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
  await s.start(); return s;
}
module.exports = { site, session };

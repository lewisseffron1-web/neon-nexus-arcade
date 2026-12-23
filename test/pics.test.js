'use strict';
/** Profile pictures, and the admin tools for one person: remove or block a picture, mute, take out of a party. */
process.env.ADMIN_PASSWORD = 'test-admin-password';
const test = require('node:test'), assert = require('node:assert/strict');
const { BASE, call, user, party, until } = require('./helper');
// just enough of a JPEG for its header to be read
const jpeg = (w = 192, h = 192, extra = 40) => { const b = Buffer.alloc(24 + extra); b.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8]); b.writeUInt16BE(h, 13); b.writeUInt16BE(w, 15); return b.toString('base64'); };
const setPic = (u, data) => call(u, '/api/account/pic', { data });
let token;
const admin = async (path, body) => { const r = await fetch(BASE + '/api/admin/' + path, { method: body ? 'POST' : 'GET', headers: { 'X-Admin-Token': token || '' }, body: body && JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
test.before(async () => { token = (await admin('login', { username: 'admin', password: process.env.ADMIN_PASSWORD })).token; assert.ok(token); });

test('only a small real JPEG from a signed-in person is kept', async () => {
  const u = await user('Pia');
  assert.equal((await setPic(null, jpeg())).status, 401);
  for (const bad of ['<svg onload=alert(1)>', Buffer.from('GIF89a' + 'x'.repeat(50)).toString('base64'), Buffer.from([0xff, 0xd8]).toString('base64'), jpeg(60000, 60000), jpeg(0, 10), jpeg(192, 192, 31000)]) assert.equal((await setPic(u, bad)).status, 400, String(bad).slice(0, 20));
  const a = await setPic(u, jpeg());
  const r = await fetch(BASE + '/api/account/pic/' + a.pic);
  assert.deepEqual([r.status, r.headers.get('content-type'), Buffer.from(await r.arrayBuffer()).toString('base64')], [200, 'image/jpeg', jpeg()]);
  assert.equal((await call(u, '/api/account/me')).pic, a.pic);
  const b = await setPic(u, jpeg(100, 100));
  assert.equal((await fetch(BASE + '/api/account/pic/' + a.pic)).status, 404, 'the old one is gone');
  assert.equal((await setPic(u, null)).pic, '');
  assert.equal((await fetch(BASE + '/api/account/pic/' + b.pic)).status, 404);
});

test('the party sees a new picture, and sees it go when an admin removes it', async () => {
  const [a, b] = await party(2), ann = { token: (await user('Ann')).token };
  const { pic } = await setPic(ann, jpeg());
  await until(() => b.party.members[0].pic === pic);
  assert.ok((await admin('overview')).pics.some(p => p.id === pic && p.name === 'Ann'));
  assert.equal((await admin('pic-remove', { name: 'ann' })).status, 200);
  await until(() => b.party.members[0].pic === '');
  assert.equal((await fetch(BASE + '/api/account/pic/' + pic)).status, 404);
  assert.ok(!(await admin('overview')).pics.some(p => p.name === 'Ann'));
  assert.equal((await setPic(ann, jpeg())).status, 200, 'removed, not blocked');
  await admin('pic-block', { name: 'Ann', on: true });
  await until(() => a.party.members[0].pic === '');
  assert.equal((await setPic(ann, jpeg())).status, 403);
  await admin('pic-block', { name: 'Ann', on: false });
  assert.equal((await setPic(ann, jpeg())).status, 200);
  await admin('switches', { picsOff: true });
  assert.equal((await setPic(ann, jpeg())).status, 403);
  assert.equal((await setPic(ann, null)).status, 200, 'taking your own off still works');
  await admin('switches', { picsOff: false });
});

test('admin: mute, take out of a party, ban', async () => {
  const [a, b, c] = await party(3);
  await admin('mute', { name: 'Ben', on: true });
  assert.equal((await b.act('chat', { text: 'hello' })).status, 403);
  await admin('mute', { name: 'Ben', on: false });
  assert.equal((await b.act('chat', { text: 'hello' })).status, 200);
  await admin('party-remove', { name: 'Ben' });
  await until(() => b.out && a.party.members.length === 2);
  assert.equal((await call({ token: (await user('Ben')).token }, '/api/party/join', { code: a.code })).status, 403);
  assert.equal((await admin('party-remove', { name: 'Ben' })).status, 404);
  await admin('ban', { kind: 'user', value: 'Cat', hours: 1 });
  await until(() => c.out && a.party.members.length === 1);
});

test('the admin sign-in comes with a normal player account', async () => {
  const j = await admin('player', {});
  assert.equal(j.name, 'Admin');
  const p = await call(j, '/api/party/create', { avatar: '🦊' });
  assert.deepEqual([p.status, p.party.members[0].name], [200, 'Admin']);
  assert.equal((await call(j, '/api/admin/overview')).status, 401, 'the player account has no admin powers');
  assert.equal((await call(null, '/api/account/login', { username: 'Admin', password: process.env.ADMIN_PASSWORD })).status, 401);
  assert.equal((await admin('player', {})).name, 'Admin', 'the same account next time');
});

test('none of it works without the admin sign-in', async () => {
  const t = token; token = 'nope';
  for (const p of ['pic-remove', 'pic-block', 'mute', 'party-remove', 'reload-all', 'player']) assert.equal((await admin(p, { name: 'Ann', on: true })).status, 401);
  token = t;
});

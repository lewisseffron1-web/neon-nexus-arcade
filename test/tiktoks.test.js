'use strict';
const test = require('node:test'), assert = require('node:assert');
const { user, call } = require('./helper');
const store = require('../lib/store'), tiktoks = require('../lib/tiktoks');
const id = n => '67183353908450951' + String(n).padStart(2, '0');

test('the shared TikTok list', async () => {
  const ann = await user('ttann'), ben = await user('ttben');
  assert.equal((await call(null, '/api/tiktoks', { id: id(1) })).status, 401, 'adding needs an account');
  for (const bad of ['', '12', '"><img src=x>', { a: 1 }]) assert.equal((await call(ann, '/api/tiktoks', { id: bad })).status, 400);
  const both = await Promise.all([call(ann, '/api/tiktoks', { id: id(1) }), call(ben, '/api/tiktoks', { id: id(2) })]);
  assert.deepEqual(both.map(r => r.status), [200, 200]);
  assert.equal((await call(ben, '/api/tiktoks', { id: id(1) })).status, 409, 'no doubles');
  const seen = async () => (await call(null, '/api/tiktoks')).list.map(t => t.id).sort();
  assert.deepEqual(await seen(), [id(1), id(2)], 'adding together loses nothing, and anyone can watch');
  assert.equal((await call(ben, '/api/tiktoks/remove', { id: id(1) })).status, 404, 'not yours');
  assert.equal((await call(ann, '/api/tiktoks/remove', { id: id(1) })).status, 200);
  assert.equal((await call(ben, '/api/admin/tiktok-remove', { id: id(2) })).status, 401, 'admin only');
  await store.set('user:ttann', { ...(await store.get('user:ttann')), muted: true });
  assert.equal((await call(ann, '/api/tiktoks', { id: id(3) })).status, 403);
  assert.equal(await tiktoks.remove(t => t.id === id(2)), 1);
  assert.deepEqual(await seen(), []);
});

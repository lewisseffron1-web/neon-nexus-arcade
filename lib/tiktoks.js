'use strict';
/**
 * The shared TikTok list people scroll through: video numbers only, newest first. TikTok's own player shows them.
 * Anyone can watch; adding needs an account, and people can take back what they added.
 */
const store = require('./store');
const { authUser, userKey } = require('./social');
const KEY = 'tiktoks', MAX = 300, MAX_EACH = 60;

const list = async () => (await store.get(KEY)) || [];
let last = Promise.resolve();
// one change at a time, so two people adding together can't lose each other's video
function change(fn) {
  const run = last.then(async () => { const before = await list(), after = fn(before); if (after.length !== before.length || after[0] !== before[0]) await store.set(KEY, after); return before.length - after.length; });
  last = run.catch(() => {});
  return run;
}
const remove = drop => change(l => l.filter(t => !drop(t)));

function makeHandler({ json, readJson, hitRate }) {
  return async function handleTikToks(req, res, url, pathname) {
    if (pathname !== '/api/tiktoks' && pathname !== '/api/tiktoks/remove') return false;
    try {
      if (req.method === 'GET' && pathname === '/api/tiktoks') return json(res, 200, { ok: true, list: await list() }), true;
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' }), true;
      const a = await authUser(req);
      if (!a) return json(res, 401, { ok: false, error: 'Sign in to add TikToks.' }), true;
      if (hitRate(req, 15, 'tiktoks:' + a.name)) return json(res, 429, { ok: false, error: 'That’s a lot at once. Wait a minute.' }), true;
      const body = await readJson(req), id = String((body && body.id) || '');
      if (!/^\d{15,22}$/.test(id)) return json(res, 400, { ok: false, error: 'That is not a TikTok video.' }), true;
      if (pathname === '/api/tiktoks/remove') {
        const gone = await remove(t => t.id === id && t.by === a.name);
        return json(res, gone ? 200 : 404, gone ? { ok: true } : { ok: false, error: 'You can only remove TikToks you added.' }), true;
      }
      if (((await store.get(userKey(a.name))) || {}).muted) return json(res, 403, { ok: false, error: 'An admin has muted you, so you can’t add TikToks.' }), true;
      let error = '';
      await change(l => {
        if (l.some(t => t.id === id)) error = 'That one is already in the list.';
        else if (l.filter(t => t.by === a.name).length >= MAX_EACH) error = `You have ${MAX_EACH} in the list. Remove one first.`;
        return error ? l : [{ id, by: a.name, at: Date.now() }, ...l].slice(0, MAX);
      });
      return json(res, error ? 409 : 200, error ? { ok: false, error } : { ok: true }), true;
    } catch (e) {
      json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong. Try again.' });
      return true;
    }
  };
}
module.exports = { makeHandler, remove };

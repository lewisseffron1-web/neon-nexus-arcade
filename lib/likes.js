'use strict';
/**
 * "Your friends like": the most-favourited games among people who have added each other.
 * Friend lists are one-sided (anyone can add any username), so a player's favourites only count
 * when their own synced save has the person asking on its friends list. The answer is one merged
 * list of game ids: no names, no counts.
 */
const store = require('./store');
const { authUser, cleanUser, USERNAME_RE } = require('./social');
const MAX_NAMES = 50, MAX_GAMES = 24;

// a list out of someone's save; saves are written by browsers, so expect anything
function savedList(save, key) { try { const v = JSON.parse(save.data[key]); return Array.isArray(v) ? v : []; } catch { return []; } }

async function friendsLikes(me, names) {
  me = me.toLowerCase();
  const asked = [...new Set(names.slice(0, MAX_NAMES).map(n => cleanUser(n).toLowerCase()))].filter(n => n !== me && USERNAME_RE.test(n));
  const count = new Map();
  for (const save of await Promise.all(asked.map(n => store.get('save:' + n)))) {
    if (!save || !savedList(save, 'nx_friends').some(f => typeof f === 'string' && f.toLowerCase() === me)) continue;
    const ids = savedList(save, 'nx_games_favs').map(g => g && g.id).filter(id => typeof id === 'string' && /^[a-z0-9-]{1,80}$/.test(id));
    for (const id of new Set(ids.slice(0, 100))) count.set(id, (count.get(id) || 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_GAMES).map(([id]) => id);
}

function makeHandler({ json, readJson, hitRate }) {
  return async function handleLikes(req, res, url, pathname) {
    if (req.method !== 'POST' || pathname !== '/api/likes/friends') return false;
    try {
      const a = await authUser(req);
      if (!a) return json(res, 401, { ok: false, error: 'Sign in to see what your friends like.' }), true;
      if (hitRate(req, 10, 'likes:' + a.name)) return json(res, 429, { ok: false, error: 'Too many requests' }), true; // per player: a school shares one address
      const body = await readJson(req);
      if (!body || !Array.isArray(body.names)) return json(res, 400, { ok: false, error: 'Send a list of names.' }), true;
      return json(res, 200, { ok: true, games: await friendsLikes(a.name, body.names) }), true;
    } catch (e) {
      json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Something went wrong. Try again.' });
      return true;
    }
  };
}
module.exports = { makeHandler, friendsLikes };

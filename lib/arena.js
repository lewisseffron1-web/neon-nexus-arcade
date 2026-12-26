'use strict';
/**
 * Block Arena online 1v1: two players per room, every message passed straight to the other one.
 * WebSockets cost far fewer free-plan requests than 20 HTTP posts a second.
 * shortcut: only cf/worker.js uses it (a plain node server.js has no WebSocket server), add one there if matches should work on Render too.
 */
const crypto = require('node:crypto');
const { Rooms } = require('./keep'), play = require('./play');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', AWAY = 30000; // how long a seat is kept after a restart

// a room: { code, seats: [{ name, token, ws }], watchers: [ws], map, begun }
const rooms = new Rooms('arena',
  r => ({ code: r.code, map: r.map, begun: r.begun, seats: r.seats.map(({ name, token }) => ({ name, token })) }),
  d => { const r = { ...d, seats: d.seats.map(s => ({ ...s, ws: null })), watchers: [] }; for (const s of r.seats) s.timer = setTimeout(leave, AWAY, r, s); return r; });

const send = (ws, m) => { if (ws) try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch {} };
const shut = ws => { try { ws.close(1000, 'bye'); } catch {} };
const names = r => r.seats.map(s => s.name);
const toWatchers = (r, m) => { for (const w of r.watchers) send(w, m); };

function leave(r, seat) {
  clearTimeout(seat.timer); r.seats = r.seats.filter(s => s !== seat); r.begun = false;
  for (const s of r.seats) send(s.ws, { t: 'leave' });
  toWatchers(r, { t: 'leave' });
  if (r.seats.length) return rooms.touch(r);
  r.watchers.forEach(shut); rooms.delete(r.code);
}

// params: name, code, watch, token (to take your own seat back). ws: { send(text), close(code, why) }.
// Gives back what to call when a message comes in and when the connection has closed.
function connect(params, ws) {
  const none = { message() {}, closed() {} }, fail = error => { send(ws, { t: 'error', error }); shut(ws); return none; };
  const token = String(params.get('token') || '');
  if (play.status.onlineOff && !token) return fail(play.ONLINE_OFF);
  const name = String(params.get('name') || '').replace(/[^\w ]/g, '').trim().slice(0, 16) || 'Player';
  let code = String(params.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5), room = rooms.get(code), seat;
  if (code && !room) return fail(token ? 'That match is over.' : 'No room with that code.');
  if (params.get('watch') === '1' && room) return watch(room, ws, fail);
  if (token) {
    seat = room && room.seats.find(s => s.token === token); if (!seat) return fail('That match is over.');
    clearTimeout(seat.timer); if (seat.ws) shut(seat.ws); seat.ws = ws;
  } else {
    if (!room) {
      if (rooms.size > 500) return fail('Too many rooms right now.');
      do { code = Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join(''); } while (rooms.has(code));
      rooms.set(code, room = { code, seats: [], watchers: [], map: 0, begun: false });
    }
    if (room.seats.length >= 2) return fail('That room is full.');
    room.seats.push(seat = { name, token: crypto.randomBytes(24).toString('hex'), ws });
  }
  const at = room.seats.indexOf(seat), other = () => room.seats.find(s => s !== seat);
  send(ws, { t: 'hello', code, seat: at, names: names(room), token: seat.token, ...(token ? { back: true } : {}) });
  if (!token) { if (other()) send(other().ws, { t: 'join', name }); toWatchers(room, { t: 'names', names: names(room) }); }
  else if (other() && !room.begun && at === 0) send(ws, { t: 'join', name: other().name }); // they came while this one was away
  else if (other() && other().ws) for (const s of room.seats) send(s.ws, { t: 'back', map: room.map });
  rooms.touch(room);

  let since = Date.now(), count = 0;
  return {
    message(d) {
      const now = Date.now(); if (now - since > 1000) { since = now; count = 0; }
      if (seat.ws !== ws || ++count > 80 || typeof d !== 'string' || d.length > 2048) return; // floods and junk
      let m; try { m = JSON.parse(d); } catch { return; }
      if (other()) send(other().ws, d);
      const begins = m && m.t === 'map'; if (begins) { room.map = m.m | 0; room.begun = true; }
      rooms.touch(room, begins ? undefined : 1800e3); // still playing: the copy mustn't look abandoned
      if (room.watchers.length) toWatchers(room, `{"t":"w","s":${room.seats.indexOf(seat)},"m":${d}}`);
    },
    closed() { if (seat.ws === ws && room.seats.includes(seat)) leave(room, seat); }
  };
}
// Spectators get every message from both fighters (tagged with their seat) and send nothing on.
function watch(room, ws, fail) {
  if (room.watchers.length >= 8) return fail('That match has enough people watching.');
  room.watchers.push(ws); send(ws, { t: 'hello', code: room.code, watch: true, names: names(room), map: room.map });
  return { message() {}, closed() { room.watchers = room.watchers.filter(w => w !== ws); } };
}
module.exports = { connect, rooms };

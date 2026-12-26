'use strict';
/**
 * Keeps a copy of every online room in storage, so games carry on after an update or a crash.
 * There is no warning before a restart on Cloudflare, so a room is saved as it changes, not at the end.
 * Each kind of room is a `Rooms` map; the host connects the storage with attach() before it takes requests.
 */
const fs = require('node:fs'), path = require('node:path');
// Cloudflare's free plan stops the whole site for the day after 100,000 writes, so rooms get their own, lower limit
const LIMITS = { day: 40000, room: 900000, all: 20e6, age: 2 * 3600e3 };
const kinds = new Map();
let write = null, total = 0, day = 0, used = 0;

const today = () => { const d = Math.floor(Date.now() / 86400e3); if (d !== day) { day = d; used = 0; } return d; };
const put = (key, text) => { today(); used++; write(key, text); };

class Rooms extends Map {
  // pack(room) gives plain data without connections and timers; unpack(data) makes a room of it again
  constructor(kind, pack, unpack) { super(); this.kind = kind; this.pack = pack; this.unpack = unpack; this.kept = new Map(); kinds.set(kind, this); }
  // something in the room changed: save it now, or `gap` milliseconds after the last save
  touch(room, gap = 1000) {
    if (!write || this.get(room.code) !== room) return;
    let k = this.kept.get(room.code); if (!k) this.kept.set(room.code, k = { at: 0, size: 0, due: 0, timer: null });
    const now = Date.now(), due = Math.max(now, k.at + gap);
    if (k.due && k.due <= due) return;
    clearTimeout(k.timer); k.due = due;
    const go = () => { if (k.due === due && this.kept.get(room.code) === k) this.save(room, k); };
    if (due === now) return queueMicrotask(go); // once the change is complete
    k.timer = setTimeout(go, due - now); if (k.timer.unref) k.timer.unref();
  }
  save(room, k) {
    clearTimeout(k.timer); k.due = 0; k.at = Date.now();
    today(); if (used >= LIMITS.day) return;
    let text = ''; try { text = JSON.stringify({ at: k.at, used: used + 1, room: this.pack(room) }); } catch (e) { console.error('room not saved', this.kind, e); }
    const key = this.kind + ':' + room.code;
    if (!text || text.length > LIMITS.room || total - k.size + text.length > LIMITS.all) { if (k.size) put(key, null); total -= k.size; k.size = 0; return; } // no copy is better than an old one
    total += text.length - k.size; k.size = text.length; put(key, text);
  }
  delete(code) {
    const k = this.kept.get(code);
    if (k) { clearTimeout(k.timer); this.kept.delete(code); total -= k.size; if (k.size) put(this.kind + ':' + code, null); }
    return super.delete(code);
  }
}

// entries: [key, text] of every copy there is. save(key, text or null to forget it)
function attach(entries, save) {
  write = save;
  for (const [key, text] of entries) {
    const at = key.indexOf(':'), rooms = kinds.get(key.slice(0, at)), code = key.slice(at + 1);
    try {
      const d = JSON.parse(text); if (Math.floor(d.at / 86400e3) === today()) used = Math.max(used, d.used || 0);
      if (Date.now() - d.at > LIMITS.age) throw new Error('old');
      const room = rooms.unpack(d.room); if (!room || room.code !== code) throw new Error('broken');
      rooms.set(code, room); rooms.kept.set(code, { at: d.at, size: text.length, due: 0, timer: null }); total += text.length;
    } catch (e) { put(key, null); }
  }
}
// save everything that is still waiting its turn: only for a restart we know about
function flush() { for (const rooms of kinds.values()) for (const [code, k] of rooms.kept) if (k.due) rooms.save(rooms.get(code), k); }

// Node: one small file per room
function folder(dir) {
  const file = key => path.join(dir, key.replace(':', '-') + '.json'), list = [];
  try { for (const f of fs.readdirSync(dir)) if (/^\w+-\w+\.json$/.test(f)) list.push([f.slice(0, -5).replace('-', ':'), fs.readFileSync(path.join(dir, f), 'utf8')]); } catch {}
  attach(list, (key, text) => {
    try { if (text === null) return fs.unlinkSync(file(key)); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(key) + '.tmp', text); fs.renameSync(file(key) + '.tmp', file(key)); } catch {}
  });
}
module.exports = { Rooms, attach, flush, folder, LIMITS };

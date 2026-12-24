'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { party, until } = require('./helper');

// js-together.js with pretend players and a pretend clock, so staying in step can be checked without a browser
const read = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
function load(more = {}) {
  const w = { now: 1e6, sent: [], did: [], toasts: [] };
  const vid = { paused: true, currentTime: 0, play() { this.paused = false; w.did.push('play'); return Promise.resolve(); }, pause() { this.paused = true; w.did.push('pause'); } };
  const els = { vid, 'player-shell': { before() {} }, 'np-progress': { before() {} }, 'vid-title': { textContent: '' } };
  const VideoPlayer = {
    item: null, mode: null, speedIdx: 0,
    load(it) { this.item = it; this.mode = 'direct'; vid.currentTime = 0; vid.paused = false; w.did.push('load ' + it.url); },
    time: () => ({ cur: vid.currentTime, dur: 100 }), seekTo(s) { vid.currentTime = s; w.did.push('seek ' + Math.round(s)); }, cycleSpeed() {}, onEnded() {}
  };
  const Party = { id: 'me', party: null, listeners: [], act: (t, b) => w.sent.push(b), onParty() {}, tell() {}, isHost: () => false, member: () => ({ name: 'Ann' }) };
  const Player = { current: null, state: 'idle', playStation(s) { this.current = s; this.state = 'playing'; w.did.push('station ' + s.id); }, toggle() { this.state = this.state === 'playing' ? 'paused' : 'playing'; w.did.push('toggle'); } };
  const ctx = vm.createContext({
    URL, TextEncoder, VideoPlayer, Party, Player, Date: { now: () => w.now }, setInterval() {}, document: { createElement: () => ({}) }, $: id => els[id] || null,
    showToast: t => w.toasts.push(t), switchMainTab() {}, currentTab: 'party', icon: () => '', escapeHtml: s => s, findStation: id => id === 'heart-uk' ? { id, name: 'Heart UK' } : null, store: { json: () => [] },
    partIn: { video: true, music: true }, onPart: (name, fn) => fn(), withPart: (name, fn) => fn(), ...more
  });
  const got = vm.runInContext(read('js-together.js') + ';({ Together, qrMatrix, qrSvg, tgVideo })', ctx);
  w.hear = media => { Party.party = { members: [], media }; Together.onParty(Party.party); };
  w.run = secs => { for (let i = 0; i < secs * 4; i++) { w.now += 250; if (!vid.paused) vid.currentTime += 0.25; Together.tick(); } };
  const Together = got.Together;
  return Object.assign(w, got, { vid, VideoPlayer, Party, Player });
}
const film = (o = {}) => ({ by: 'ann', kind: 'video', src: 'https://films.example/a.mp4', title: 'A film', pos: 10, playing: true, age: 500, ...o });

test('a follower stays in step, leaves small differences alone, and never sends anything', async () => {
  const w = load();
  w.hear(film()); w.run(1);
  assert.deepEqual(w.did, [], 'nothing plays until they join');
  w.Together.join(); w.run(1);
  assert.ok(Math.abs(w.vid.currentTime - w.Together.where()) < 0.6);
  w.did.length = 0;
  w.vid.currentTime -= 1.2; w.run(10);
  assert.deepEqual(w.did, []);
  w.vid.currentTime -= 1; w.run(1);
  assert.equal(w.did.length, 1, 'more than 1.5 seconds out is corrected once');
  w.hear(film({ pos: 60, age: 0 })); w.run(0.5);
  assert.ok(Math.abs(w.vid.currentTime - 60) < 1, 'follows a skip straight away');
  w.hear(film({ pos: 61, age: 0, playing: false })); w.run(1);
  assert.ok(w.vid.paused); assert.equal(w.Together.as, 'on');
  w.hear(film({ pos: 61, age: 0 })); w.run(1);
  assert.ok(!w.vid.paused);
  w.hear(film({ src: 'https://films.example/b.mp4', pos: 0, age: 0 })); w.run(1);
  assert.equal(w.VideoPlayer.item.url, 'https://films.example/b.mp4');
  assert.deepEqual(w.sent, []);
});

test('pausing or skipping by hand leaves, and rejoining catches up', () => {
  const w = load();
  w.hear(film()); w.Together.join(); w.run(1);
  w.vid.pause(); w.run(1);
  assert.equal(w.Together.as, 'left');
  w.run(5); assert.ok(w.vid.paused, 'it isn’t started again behind their back');
  w.Together.join(); w.run(1);
  assert.ok(!w.vid.paused && Math.abs(w.vid.currentTime - w.Together.where()) < 0.6);
  w.VideoPlayer.seekTo(3); assert.equal(w.Together.as, 'left');
  w.hear(null); assert.equal(w.Together.as, '');
  assert.deepEqual(w.sent, []);
});

test('joining before the video player has loaded waits for it, once, unless they change their mind', async () => {
  let arrive, fail; const settle = () => new Promise(r => setTimeout(r, 5));
  const early = () => { const partIn = {}, w = load({ partIn, need: () => new Promise((yes, no) => { arrive = () => { partIn.video = true; yes(); }; fail = no; }) }); w.hear(film()); w.Together.join(); return w; };
  let w = early();
  w.Together.join(); w.run(3);
  assert.deepEqual([w.did, w.Together.as], [[], 'on'], 'still joining, not dropped');
  arrive(); await settle(); w.run(1);
  assert.equal(w.did.filter(d => d.startsWith('load')).length, 1);
  assert.ok(Math.abs(w.vid.currentTime - w.Together.where()) < 0.6);
  w = early(); w.Together.answer('no'); arrive(); await settle(); w.run(1);
  assert.deepEqual(w.did, []);
  w = early(); fail(new Error('No luck')); await settle(); w.run(1);
  assert.deepEqual([w.Together.as, w.toasts], ['no', ['No luck']]);
});

test('the person sharing sends changes at once and a position every ten seconds', () => {
  const w = load();
  w.VideoPlayer.load({ url: 'https://films.example/a.mp4', title: 'A film', type: 'direct' });
  w.hear(null); w.Together.share('video');
  w.hear(film({ by: 'me', pos: 0 })); w.run(9);
  assert.equal(w.sent.length, 1);
  w.run(2); assert.equal(w.sent.length, 2);
  w.vid.pause(); w.run(0.25); assert.equal(w.sent[2].playing, false);
  w.vid.currentTime = 50; w.run(0.25); assert.equal(w.sent[3].pos, 50);
});

test('radio follows by station id', async () => {
  const w = load();
  w.hear({ by: 'ann', kind: 'radio', src: 'heart-uk', title: 'x', pos: 0, playing: true, age: 0 });
  w.Together.join(); await new Promise(setImmediate); w.run(1);
  assert.deepEqual(w.did, ['station heart-uk']);
  w.Player.toggle(); w.run(1); assert.equal(w.Together.as, 'left');
});

test('sharing a station sends it once, then only changes', () => {
  const w = load();
  w.Player.playStation({ kind: 'station', id: 'heart-uk', name: 'Heart UK' });
  w.Together.share('music');
  w.hear({ by: 'me', kind: 'radio', src: 'heart-uk', title: 'Heart UK', pos: 0, playing: true, age: 0 }); w.run(30);
  assert.equal(w.sent.length, 1);
  w.Player.toggle(); w.run(1); assert.equal(w.sent.length, 2);
});

test('only web links are accepted from other people', () => {
  const w = load();
  for (const bad of ['javascript:alert(1)', 'blob:https://a.example/1', 'file:///etc/passwd', 'data:video/mp4;base64,AA', '//a.example/x.mp4', 'https://localhost/x', '']) {
    assert.equal(w.tgVideo(bad), null, bad);
    w.hear(film({ src: bad })); assert.equal(w.Together.m, null, bad);
  }
  assert.equal(w.tgVideo('https://youtu.be/dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
});

test('the server lets one person share at a time and stops when they leave', async () => {
  const [a, b, c] = await party(3);
  await b.act('media', { kind: 'video', src: 'https://films.example/a.mp4', title: 'A <b>film</b>', pos: 5, playing: true });
  await until(() => c.party.media);
  assert.equal(c.party.media.by, b.id); assert.equal(c.party.media.title, 'A bfilm/b'); assert.ok(c.party.media.age >= 0);
  assert.equal((await c.act('media', { kind: 'radio', src: 'heart-uk' })).status, 409);
  await c.act('media', { stop: true }); assert.ok(a.party.media);
  await a.act('media', { stop: true }); await until(() => !c.party.media);
});

test('a QR code matches the one a well-known encoder makes', () => {
  const { qrMatrix, qrSvg } = load();
  const want = '1111111000010001001111111/1000001010110111001000001/1011101001101011101011101/1011101001000011101011101/1011101010001101001011101/1000001001111101101000001/1111111010101010101111111/0000000001010111000000000/1010101001010110100010010/0011000110110010111100001/0011011100111000110110111/1010110111001111011100010/1111101000101000011001011/0001000100111100101001001/1011111110111010011100111/0111110111001110100010010/1010101101111001111111000/0000000010010100100011011/1111111000100111101011011/1000001000011101100011000/1011101011001000111111000/1011101001111100100111100/1011101010101111000010001/1000001000011111111011010/1111111011101000110100011';
  assert.equal(qrMatrix('https://a.uk/?party=ABCDE').map(r => r.join('')).join('/'), want);
  assert.equal(qrMatrix('x'.repeat(213)).length, 57); assert.equal(qrSvg('x'.repeat(214)), '');
});

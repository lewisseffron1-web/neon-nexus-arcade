'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '../src/js-together.js'), 'utf8');
const parse = vm.runInNewContext(src.slice(src.indexOf('function parseVideoUrl'), src.indexOf('// what someone shared')) + ';parseVideoUrl', { URL });

test('TikTok links', () => {
  const id = '6718335390845095173';
  for (const u of [`https://www.tiktok.com/@scout2015/video/${id}?is_from_webapp=1`, `tiktok.com/@a.b_c/photo/${id}`, `https://m.tiktok.com/v/${id}.html`, `https://www.tiktok.com/player/v1/${id}`]) {
    const it = parse(u);
    assert.equal(it.type + it.id, 'tiktok' + id, u);
    assert.equal(parse(it.url).id, id, 'the link a party gets still works');
  }
  for (const u of ['https://vm.tiktok.com/ZSsUDnLF9/', 'vt.tiktok.com/ZSsUDnLF9', 'https://www.tiktok.com/t/ZSsUDnLF9/']) {
    const it = parse(u);
    assert.ok(it.type === 'tiktok' && it.short && it.id === 'ZSsUDnLF9', u);
    assert.equal(parse(it.url).id, 'ZSsUDnLF9');
  }
  for (const u of ['https://www.tiktok.com/@scout2015', `https://tiktok.com.evil.com/@a/video/${id}`, `https://nottiktok.com/@a/video/${id}`, 'https://www.tiktok.com/@a/video/12"onload=x']) assert.notEqual(parse(u).type, 'tiktok', u);
});

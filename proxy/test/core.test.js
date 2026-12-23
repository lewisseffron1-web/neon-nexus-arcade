import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLOW } from '../allowlist.js';
import { isSafeHost, buildAllow, findEntry, targetFromPath, toProxy, rewriteUrl, rewriteSrcset, rewriteCss, rewriteScriptText, rewriteSetCookie, rewriteLocation, recoverFromReferer } from '../core.js';

const O = 'https://proxy.test';
const allow = buildAllow(ALLOW, 'echo.example.org');

test('unsafe hosts are refused', () => {
  for (const h of ['localhost', 'a.localhost', '127.0.0.1', '10.0.0.1', '169.254.169.254', '0x7f000001', '2130706433', '[::1]', '::1', 'foo', 'x.internal',
    'evil.workers.dev', 'api.cloudflare.com', 'lsarcade.com', 'proxy.lsarcade.com', 'user@famobi.com', 'famobi.com:8080', '1.2.3.4.5', '-a.com', 'a..com', '', null]) {
    assert.equal(isSafeHost(h), false, String(h));
  }
  assert.equal(isSafeHost('games.cdn.famobi.com'), true);
});

test('allowlist matching', () => {
  assert.ok(findEntry('play.famobi.com', '/x', allow));
  assert.ok(findEntry('famobi.com', '/', allow));
  assert.equal(findEntry('famobi.com.evil.com', '/', allow), null);
  assert.equal(findEntry('notfamobi.com', '/', allow), null);
  assert.equal(findEntry('example.com', '/', allow), null);
  assert.ok(findEntry('www.youtube.com', '/oembed', allow));
  assert.equal(findEntry('www.youtube.com', '/embed/abc', allow), null, 'YouTube player stays direct');
  assert.equal(findEntry('googlevideo.com', '/', allow), null);
  assert.ok(findEntry('www.tiktok.com', '/oembed', allow));
  assert.equal(findEntry('www.tiktok.com', '/player/v1/6718335390845095173', allow), null, 'TikTok player stays direct');
  assert.ok(findEntry('echo.example.org', '/', allow).ws, 'EXTRA_HOSTS entries');
  assert.equal(buildAllow([{ host: '127.0.0.1' }, { host: 'localhost' }], 'evil.workers.dev').length, 0, 'unsafe entries dropped even if listed');
});

test('targetFromPath', () => {
  const t = targetFromPath('/p/games.cdn.famobi.com/html5games/s/x/v1/', '?a=1', allow);
  assert.equal(t.url.href, 'https://games.cdn.famobi.com/html5games/s/x/v1/?a=1');
  assert.equal(targetFromPath('/p/example.com/', '', allow).status, 403);
  assert.equal(targetFromPath('/p/127.0.0.1/', '', allow).status, 403);
  assert.equal(targetFromPath('/p/localhost/', '', allow).status, 403);
  assert.equal(targetFromPath('/p/http:play.famobi.com/', '', allow).status, 403, 'http only when allowed');
  assert.equal(targetFromPath('/p/play.famobi.com%2F@evil.com/', '', allow).status, 403);
  assert.equal(targetFromPath('/p/play.famobi.com:81/', '', allow).status, 403);
  assert.equal(targetFromPath('/q/play.famobi.com/', '', allow).status, 404);
  assert.equal(targetFromPath('/p/www.youtube.com/embed/abc', '', allow).status, 403);
  const h = targetFromPath('/p/http:plain.example/', '', buildAllow([{ host: 'plain.example', http: true }]));
  assert.equal(h.url.href, 'http://plain.example/');
});

test('toProxy and rewriteUrl', () => {
  assert.equal(toProxy('https://img.cdn.famobi.com/a.png?x=1#h', O, allow), O + '/p/img.cdn.famobi.com/a.png?x=1#h');
  assert.equal(toProxy('http://img.cdn.famobi.com/a.png', O, allow), O + '/p/img.cdn.famobi.com/a.png', 'http upgraded to https');
  assert.equal(toProxy('wss://echo.example.org/s', O, allow), 'wss://proxy.test/p/echo.example.org/s');
  assert.equal(toProxy('https://ads.google.com/x', O, allow), null);
  assert.equal(toProxy('https://famobi.com:444/x', O, allow), null);
  const doc = new URL('https://games.cdn.famobi.com/g/v1/index.html');
  assert.equal(rewriteUrl('a.js', doc, O, allow), O + '/p/games.cdn.famobi.com/g/v1/a.js');
  assert.equal(rewriteUrl('/root.js', doc, O, allow), O + '/p/games.cdn.famobi.com/root.js');
  assert.equal(rewriteUrl('//img.cdn.famobi.com/i.png', doc, O, allow), O + '/p/img.cdn.famobi.com/i.png');
  assert.equal(rewriteUrl('https://www.googletagmanager.com/gtm.js', doc, O, allow), 'https://www.googletagmanager.com/gtm.js', 'others stay direct');
  assert.equal(rewriteUrl('data:image/png;base64,AA', doc, O, allow), 'data:image/png;base64,AA');
  assert.equal(rewriteUrl('javascript:void(0)', doc, O, allow), 'javascript:void(0)');
  assert.equal(rewriteSrcset('a.png 1x, https://x.com/b.png 2x', doc, O, allow), O + '/p/games.cdn.famobi.com/g/v1/a.png 1x, https://x.com/b.png 2x');
});

test('CSS and inline scripts', () => {
  const doc = new URL('https://games.cdn.famobi.com/g/css/s.css');
  assert.equal(rewriteCss('a{background:url("../i.png")} @import \'x.css\';', doc, O, allow),
    `a{background:url("${O}/p/games.cdn.famobi.com/g/i.png")} @import '${O}/p/games.cdn.famobi.com/g/css/x.css';`);
  assert.equal(rewriteScriptText('r = "https://games.cdn.famobi.com/x/?a=1"', O, allow), `r = "${O}/p/games.cdn.famobi.com/x/?a=1"`);
  assert.equal(rewriteScriptText('r = "https:\\/\\/games.cdn.famobi.com\\/x"', O, allow), 'r = "https:\\/\\/proxy.test\\/p\\/games.cdn.famobi.com\\/x"');
  assert.equal(rewriteScriptText('r = "//www.googletagmanager.com/gtm.js"', O, allow), 'r = "//www.googletagmanager.com/gtm.js"');
  assert.equal(rewriteScriptText('u = "https://www.youtube.com/embed/x"', O, allow), 'u = "https://www.youtube.com/embed/x"', 'path-limited hosts untouched');
});

test('cookies, redirects, referer recovery', () => {
  assert.equal(rewriteSetCookie('sid=1; Domain=.famobi.com; Path=/api; HttpOnly; SameSite=Lax', 'api.famobi.com'),
    'sid=1; HttpOnly; Path=/p/api.famobi.com/api; Secure; SameSite=None; Partitioned');
  const from = new URL('https://play.famobi.com/g/A1');
  assert.equal(rewriteLocation('https://games.cdn.famobi.com/x', from, O, allow), O + '/p/games.cdn.famobi.com/x');
  assert.equal(rewriteLocation('/other', from, O, allow), O + '/p/play.famobi.com/other');
  assert.equal(rewriteLocation('http://169.254.169.254/latest', from, O, allow), 'http://169.254.169.254/latest', 'not fetched by the proxy: the browser goes there itself');
  assert.equal(rewriteLocation('javascript:alert(1)', from, O, allow), null);
  assert.equal(recoverFromReferer('/assets/a.js', '?v=2', O + '/p/play.famobi.com/g/A1', O), O + '/p/play.famobi.com/assets/a.js?v=2');
  assert.equal(recoverFromReferer('/assets/a.js', '', 'https://evil.test/p/play.famobi.com/', O), null);
});

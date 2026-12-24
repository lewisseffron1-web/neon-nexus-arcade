'use strict';
// The AI page (ai/web): its plain functions, and that every file it needs is served, with the right headers, and saved for offline use.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { BASE } = require('./helper'), { AI_FILES } = require('../server.js');
const WEB = path.join(__dirname, '../ai/web'), chat = import(path.join(WEB, 'chat.js'));

test('replies become safe HTML', async () => {
  const { toHtml } = await chat;
  assert.equal(toHtml('Hi **you** and *me*\nline 2\n\nnext'), '<p>Hi <b>you</b> and <i>me</i><br>line 2</p><p>next</p>');
  assert.equal(toHtml('2 * 3 * 4 = 24'), '<p>2 * 3 * 4 = 24</p>');
  assert.equal(toHtml('- a\n- b\n\n1. x\n\n2. y'), '<ul><li>a</li><li>b</li></ul><ol start="1"><li>x</li><li>y</li></ol>');
  assert.equal(toHtml('`a ** b ** c`'), '<p><code>a ** b ** c</code></p>');
  assert.equal(toHtml('## T\n```js\nif (a < b) {\n\n  x()'), '<h3>T</h3><pre><code>if (a &lt; b) {\n\n  x()</code></pre>', 'an unfinished code block still shows');
  for (const bad of ['<img src=x onerror=alert(1)>', '**<script>x</script>**', '`<b>`', '```\n</code><script>\n```', '# <svg onload=x>', '- <a href="javascript:x">'])
    assert.ok(!/<(img|script|svg|a)\b/i.test(toHtml(bad)), bad);
});
test('long chats keep the newest messages, starting with a question', async () => {
  const { fit } = await chat, m = (role, n) => ({ role, content: 'x'.repeat(n) });
  const c = [m('user', 10), m('assistant', 10), m('user', 10), m('assistant', 10), m('user', 10)];
  assert.equal(fit(c, 1000).length, 5);
  assert.deepEqual(fit(c, 30), c.slice(2));
  assert.deepEqual(fit(c, 20), c.slice(4), 'never starts with an answer');
  assert.deepEqual(fit([m('user', 999)], 10).length, 1, 'the last message always stays');
});
test('the page, its files and its headers', async () => {
  assert.deepEqual(fs.readdirSync(WEB).sort(), Object.keys(AI_FILES).sort());
  const r = await fetch(BASE + '/ai/'), csp = r.headers.get('content-security-policy');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(r.headers.get('cross-origin-embedder-policy'), 'require-corp');
  assert.match(csp, /connect-src 'self' blob: https:\/\/huggingface\.co https:\/\/\*\.hf\.co;/);
  assert.equal((await fetch(BASE + '/ai/../server.js')).headers.get('cross-origin-opener-policy'), null);
  assert.equal((await fetch(BASE + '/ai/nope.js')).status, 404);
  const files = [...fs.readFileSync(path.join(WEB, 'ai.js'), 'utf8').match(/const FILES = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of files) assert.equal((await fetch(BASE + f)).status, 200, f);
  for (const f of Object.keys(AI_FILES)) if (!/index|licence/.test(f)) assert.ok(files.includes('/ai/' + f), f + ' is saved for offline use');
});

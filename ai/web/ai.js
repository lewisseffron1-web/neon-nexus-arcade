// The AI page. A language model runs in this browser with wllama (llama.cpp as WebAssembly, MIT licence).
// The model comes from Hugging Face once, is kept in the browser's own storage, and nothing typed here is sent anywhere.
import { Wllama } from './wllama-4.1.0.js';
import { toHtml, fit, typicalSeconds } from './chat.js';

// Gemma 4 E2B by Google (Apache 2.0), squeezed to 4 bits. The long number pins the exact file, so it can't change under us.
const MODEL = { size: 2620370976, url: 'https://huggingface.co/unsloth/gemma-4-E2B-it-qat-GGUF/resolve/66a399f68ddd113b06dff02fca9523e55465d11d/gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf' };
const FILES = ['/ai/', '/ai/ai.css', '/ai/ai.js', '/ai/chat.js', '/ai/wllama-4.1.0.js', '/ai/wllama-4.1.0.wasm', '/icons/icon-192.png'];
const CONTEXT = 8192; // tokens
const SYSTEM = `You are the AI on LS Arcade, a website with games, chess, quizzes, music and videos. You run entirely inside the visitor's browser, with no internet access.
Answer simple questions in one or two sentences, straight away. For maths and puzzles, show short working first, then the answer. Be friendly. If you are not sure of a fact, say so instead of guessing.
Visitors may be young: keep everything suitable for a 12 year old. If someone seems to be in danger or thinking about hurting themselves, be warm, say you are sorry it feels that way, and ask them to talk to an adult they trust. In the UK they can call Childline free on 0800 1111 or Samaritans on 116 123, or 999 in an emergency.
Write plain text or simple Markdown, never LaTeX. Today is ${new Date().toDateString()}.`;

// settings about this computer: no nx_ in the names, so they are not synced to other devices
const $ = id => document.getElementById(id);
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const show = (id, on) => { $(id).hidden = !on; };
const error = t => { $('error').textContent = t; };
const busy = t => { show('busy', !!t); $('busy-t').textContent = t || ''; };
const gb = n => (n / 1e9).toFixed(1) + ' GB';

try { for (const [k, v] of Object.entries(JSON.parse(get('ai_look')) || {})) document.documentElement.style.setProperty(k, v); } catch {}

const quiet = { debug() {}, log() {}, warn: console.warn, error: console.error };
const engine = () => new Wllama({ default: '/ai/wllama-4.1.0.wasm' }, { logger: quiet, suppressNativeLog: true });
let ai = engine(), saved = null, chat = [], stop = null;

/* ---------- start-up ---------- */
async function start() {
  // Hugging Face refuses downloads from every workers.dev address, so the AI lives at the site's own domain
  if (location.hostname.endsWith('.workers.dev')) return location.replace('https://lsarcade.com/ai/');
  if (!navigator.storage?.getDirectory) return error('This browser is too old to run the AI. Try the latest Chrome or Edge.');
  $('get').textContent += ` (${gb(MODEL.size)})`;
  saved = (await ai.modelManager.getModels()).find(m => m.url === MODEL.url);
  if (saved) { keepOffline().catch(console.warn); return ready(); } // again, in case an update added files
  show('intro', true);
}

$('get').onclick = async () => {
  const ctl = new AbortController();
  error(''); show('intro', false); busy('Starting the download…'); show('bar', true); show('cancel', true);
  $('cancel').onclick = () => ctl.abort();
  try {
    const { quota = Infinity, usage = 0 } = await navigator.storage.estimate();
    // what an earlier, paused download already saved counts in `usage`, so only the total is compared
    if (quota < MODEL.size * 1.05) throw Object.assign(new Error(), { name: 'QuotaExceededError', left: quota - usage });
    saved = await ai.modelManager.downloadModel(MODEL.url, { signal: ctl.signal, progressCallback: ({ loaded }) => {
      $('bar').value = loaded / MODEL.size;
      $('busy-t').textContent = `Downloading: ${gb(loaded)} of ${gb(MODEL.size)}. You only do this once.`;
    } });
    await keepOffline();
    show('bar', false); show('cancel', false);
    await ready();
  } catch (e) {
    show('bar', false); show('cancel', false); busy(''); show('intro', true);
    if (ctl.signal.aborted) { error('Paused. Press the button to carry on.'); return; }
    console.error(e);
    error(/quota|space/i.test(e.name + e.message) ? `There isn’t room for it: it needs ${gb(MODEL.size)}. Free up some disk space, and use a normal window instead of a private or guest one.`
      : 'The download stopped. Check the internet connection, then press the button to carry on. If it never starts, this network may be blocking huggingface.co.');
  }
};

// Saves this page as well, so it opens without internet. sw.js answers from the same cache.
async function keepOffline() {
  await navigator.storage.persist?.();
  if (!('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.register('/sw.js');
  const cache = await caches.open('ls-ai');
  for (const f of FILES) if (!await cache.match(f)) await cache.add(f);
}

/* ---------- loading, and choosing between the graphics chip and the processor ---------- */
const within = (seconds, job) => Promise.race([job, new Promise((_, no) => setTimeout(no, seconds * 1000, new Error(`Took over ${seconds} seconds`)))]);
async function load(chip) {
  const old = ai; ai = engine();
  await within(5, old.exit()).catch(() => {});
  await within(180, ai.loadModel(saved, { n_ctx: CONTEXT, n_gpu_layers: chip === 'gpu' ? 999 : 0 }));
}
// a real graphics chip, not one the browser acts out in software
async function hasGpu() {
  const a = await navigator.gpu?.requestAdapter().catch(() => null);
  return !!a && !a.info?.isFallbackAdapter && a.info?.architecture !== 'swiftshader';
}
const PASSAGE = 'Paris is a large city on the river Seine in the north of France. It is known for its museums, its food and the Eiffel Tower, which was finished in 1889. About two million people live there, and many more visit every year. ';
// Seconds for a typical question on what is loaded now. The first run only warms it up. Infinity if the answer is nonsense: some graphics drivers do that.
async function time() {
  let t = Infinity;
  for (const n of [1, 2]) {
    const r = await ai.createChatCompletion({ messages: [{ role: 'user', content: `Note ${n}. ${PASSAGE.repeat(3)}\nWhich country is that city in? Answer in one short sentence.` }], max_tokens: 24, temperature: 0, cache_prompt: false, chat_template_kwargs: { enable_thinking: false } });
    t = /france/i.test(r.choices[0].message.content) ? typicalSeconds(r.timings) : Infinity;
  }
  return t;
}
async function fastest() {
  if (!await hasGpu()) return 'cpu';
  let gpu = Infinity;
  try { busy('Testing your graphics chip…'); gpu = await within(120, load('gpu').then(time)); } catch (e) { console.warn(e); }
  busy('Testing your processor…'); await load('cpu');
  return gpu < await time() ? 'gpu' : 'cpu';
}
async function ready(test) {
  error(''); show('form', false); show('opts', false); show('options', false); $('speed').textContent = '';
  try {
    let chip = test ? null : get('ai_chip');
    if (!chip) { chip = await fastest(); put('ai_chip', chip); }
    busy('Waking up the AI…');
    try { await load(chip); } catch (e) {
      if (chip === 'cpu') throw e;
      console.warn(e); chip = 'cpu'; put('ai_chip', chip); await load(chip);
    }
    // reads the instructions now, so the first answer starts sooner
    await ai.createChatCompletion({ messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: 'Hi' }], max_tokens: 1, chat_template_kwargs: { enable_thinking: false } });
    $('chip').value = chip; show('chip', true); $('chip').disabled = $('retest').disabled = !await hasGpu();
    busy(''); show('form', true); show('opts', true); show('clear', chat.length > 0); $('text').focus();
  } catch (e) {
    console.error(e); busy(''); show('opts', true);
    error('The AI couldn’t start. Close other tabs and reload this page. If that doesn’t help, delete the AI under Options and download it again.');
  }
}

/* ---------- chatting ---------- */
function bubble(role) { const d = document.createElement('div'); d.className = 'msg ' + role; $('chat').append(d); return d; }
const setBusy = on => { $('send').textContent = on ? 'Stop' : 'Send'; $('opts').disabled = $('clear').disabled = on; if (on) { show('options', false); $('opts').setAttribute('aria-expanded', 'false'); } };

async function answer(box, think) {
  const main = $('main'); let text = '', thought = '', last, frame = 0;
  box.innerHTML = '<details hidden><summary>Thinking…</summary><div></div></details><div class="out"><p class="muted">…</p></div>';
  const [more, out] = box.children;
  const draw = () => {
    frame = 0; const down = main.scrollHeight - main.scrollTop - main.clientHeight < 80;
    more.hidden = !thought.trim(); more.lastChild.textContent = thought.trim();
    if (text) { out.innerHTML = toHtml(text); more.firstChild.textContent = 'What it was thinking'; }
    if (down) main.scrollTop = main.scrollHeight;
  };
  const room = (CONTEXT - 2048) * 3 - SYSTEM.length; // about 3 characters to a token
  try {
    for await (const c of await ai.createChatCompletion({ messages: [{ role: 'system', content: SYSTEM }, ...fit(chat, room)], stream: true, abortSignal: stop.signal,
      max_tokens: think ? 1536 : 1024, temperature: .4, top_k: 64, top_p: .95, chat_template_kwargs: { enable_thinking: think } })) {
      last = c; const d = c.choices[0]?.delta || {};
      text += d.content || ''; thought += d.reasoning_content || '';
      frame ||= requestAnimationFrame(draw);
    }
  } finally { cancelAnimationFrame(frame); draw(); }
  if (last?.timings) $('speed').textContent = `${Math.round(last.timings.predicted_per_second * .75)} words a second`;
  return text;
}

$('form').onsubmit = async e => {
  e.preventDefault();
  if (stop) return stop.abort();
  const q = $('text').value.trim(); if (!q) return;
  error(''); $('text').value = ''; stop = new AbortController(); setBusy(true);
  chat.push({ role: 'user', content: q }); bubble('user').textContent = q;
  const box = bubble('ai'); $('main').scrollTop = $('main').scrollHeight; show('clear', true);
  let text = '', failed = null;
  try {
    text = await answer(box, $('think').checked);
    if (!text.trim() && $('think').checked) text = await answer(box, false); // it thought until it ran out of room
  } catch (err) { if (!stop.signal.aborted) failed = err; text = box.querySelector('.out').innerText.replace(/^…$/, ''); }
  if (text.trim()) chat.push({ role: 'assistant', content: text }); else { chat.pop(); box.previousSibling.remove(); box.remove(); $('text').value = q; show('clear', chat.length > 0); }
  stop = null; setBusy(false);
  if (!failed) return $('text').focus();
  console.error(failed);
  if (get('ai_chip') === 'gpu') { put('ai_chip', 'cpu'); await ready(); error('The graphics chip stopped working, so the AI now runs on the processor. Please ask again.'); }
  else { await ready(); error('Something went wrong with that one. Try a shorter message, or start a new chat.'); }
};
$('text').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!stop) $('form').requestSubmit(); } };
$('clear').onclick = () => { chat = []; $('chat').textContent = ''; error(''); show('clear', false); $('text').focus(); };

/* ---------- options ---------- */
$('opts').onclick = () => { show('options', $('options').hidden); $('opts').setAttribute('aria-expanded', String(!$('options').hidden)); };
$('chip').onchange = () => { put('ai_chip', $('chip').value); ready(); };
$('retest').onclick = () => ready(true);
$('remove').onclick = async () => {
  if (!confirm('Delete the AI from this browser? You can download it again later.')) return;
  await ai.exit().catch(() => {}); await saved.remove(); await caches.delete('ls-ai'); try { localStorage.removeItem('ai_chip'); } catch {}
  location.reload();
};

start().catch(e => { console.error(e); error('The AI page couldn’t start. Use a normal window instead of a private one, then reload.'); });

'use strict';
/**
 * The "we've moved" page the old address shows when MOVED_TO is set: the new link, how to keep it
 * (drag it to the desktop or bookmark it), and a picture of the drag.
 */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function movedPage(target) {
  const url = esc(target);
  const short = esc(target.replace(/^https:\/\//, ''));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>We've moved! Save the new link</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #e8ecff;
    background: radial-gradient(1200px 600px at 20% -10%, #1d3b5a 0%, transparent 60%), radial-gradient(900px 500px at 110% 10%, #3b1d5a 0%, transparent 55%), #0a0d1a;
    display: flex; justify-content: center; padding: 32px 16px; }
  main { width: 100%; max-width: 860px; }
  .badge { display: inline-block; background: #ff4d6d; color: #fff; font-weight: 800; font-size: 13px; letter-spacing: .08em; padding: 6px 12px; border-radius: 999px; text-transform: uppercase; }
  h1 { font-size: clamp(30px, 6vw, 52px); line-height: 1.05; margin: 14px 0 8px; }
  h1 span { background: linear-gradient(90deg, #5ef2d6, #7aa8ff, #c08bff); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .lead { font-size: 18px; color: #b8c0e0; margin: 0 0 26px; }
  .card { background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); border-radius: 20px; padding: 22px; margin-bottom: 18px; }
  .newlink { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .drag { flex: 1 1 320px; display: flex; align-items: center; gap: 12px; text-decoration: none; color: #0a0d1a; font-weight: 800; font-size: clamp(15px, 2.6vw, 20px);
    background: linear-gradient(90deg, #5ef2d6, #7aa8ff); padding: 16px 18px; border-radius: 14px; cursor: grab; word-break: break-all;
    box-shadow: 0 0 0 4px rgba(94,242,214,.18), 0 10px 30px rgba(94,242,214,.25); animation: glow 2s ease-in-out infinite; }
  .drag:active { cursor: grabbing; }
  .drag .ico { flex: none; width: 34px; height: 34px; border-radius: 9px; background: #0a0d1a; color: #5ef2d6; display: grid; place-items: center; font-size: 18px; }
  @keyframes glow { 50% { box-shadow: 0 0 0 8px rgba(94,242,214,.08), 0 10px 40px rgba(94,242,214,.4); } }
  button, .go { font: inherit; font-weight: 700; border: 0; border-radius: 12px; padding: 14px 18px; cursor: pointer; text-decoration: none; }
  button { background: #1c2340; color: #e8ecff; border: 1px solid rgba(255,255,255,.15); }
  .go { background: #fff; color: #0a0d1a; }
  .hint { color: #8f98bd; font-size: 14px; margin: 12px 0 0; }
  h2 { font-size: 20px; margin: 0 0 14px; }
  .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  .step { background: rgba(0,0,0,.25); border-radius: 14px; padding: 12px; text-align: center; }
  .step svg { width: 100%; height: auto; display: block; }
  .step b { display: block; margin-top: 8px; }
  .step small { color: #8f98bd; }
  .num { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: #7aa8ff; color: #0a0d1a; font-weight: 800; margin-right: 6px; }
  .other { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .other div { background: rgba(0,0,0,.25); border-radius: 14px; padding: 14px; }
  kbd { background: #1c2340; border: 1px solid rgba(255,255,255,.2); border-bottom-width: 3px; border-radius: 6px; padding: 1px 7px; font-family: inherit; font-weight: 700; }
  .warn { border-color: rgba(255,77,109,.5); background: rgba(255,77,109,.08); display: flex; gap: 14px; align-items: flex-start; }
  .warn .x, .acct .x { flex: none; font-size: 28px; }
  .acct { border-color: rgba(122,168,255,.5); background: rgba(122,168,255,.08); display: flex; gap: 14px; align-items: flex-start; }
  .acct p { margin: 4px 0 0; color: #cfdcff; }
  .warn p { margin: 4px 0 0; color: #ffc2cd; }
  .old { text-decoration: line-through; opacity: .8; }
  @media (max-width: 640px) { .steps, .other { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<main>
  <span class="badge">We've moved</span>
  <h1>Neon Nexus is now <span>LS Arcade</span> on Cloudflare</h1>
  <p class="lead">Same games, same everything, at a new address that's faster and doesn't go to sleep. Save the new link now, because this old one is going away.</p>

  <section class="card">
    <h2>The new link</h2>
    <div class="newlink">
      <a class="drag" id="link" href="${url}" draggable="true" title="Drag me to your desktop!"><span class="ico">&#9650;</span>${short}</a>
      <button type="button" id="copy">Copy link</button>
      <a class="go" href="${url}">Go there now &rarr;</a>
    </div>
    <p class="hint">Tip: grab the glowing box above and drag it onto your desktop. That makes a shortcut you can double-click any time.</p>
  </section>

  <section class="card">
    <h2>How to save it to your desktop</h2>
    <div class="steps">
      <div class="step">
        <svg viewBox="0 0 200 130" aria-hidden="true">
          <rect x="6" y="8" width="188" height="114" rx="10" fill="#1c2340" stroke="#3a4470"/>
          <circle cx="20" cy="20" r="4" fill="#ff5f57"/><circle cx="32" cy="20" r="4" fill="#febc2e"/><circle cx="44" cy="20" r="4" fill="#28c840"/>
          <rect x="18" y="48" width="164" height="30" rx="7" fill="url(#g1)"/>
          <rect x="24" y="55" width="16" height="16" rx="4" fill="#0a0d1a"/>
          <rect x="48" y="59" width="110" height="8" rx="4" fill="#0a0d1a" opacity=".55"/>
          <path d="M120 70 l0 34 l9 -8 l7 15 l7 -3 l-7 -15 l12 0 z" fill="#fff" stroke="#0a0d1a" stroke-width="2"/>
          <defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#5ef2d6"/><stop offset="1" stop-color="#7aa8ff"/></linearGradient></defs>
        </svg>
        <b><span class="num">1</span>Click and hold</b>
        <small>Press on the glowing link box and keep holding.</small>
      </div>
      <div class="step">
        <svg viewBox="0 0 200 130" aria-hidden="true">
          <rect x="6" y="8" width="110" height="80" rx="10" fill="#1c2340" stroke="#3a4470"/>
          <rect x="18" y="38" width="86" height="22" rx="6" fill="url(#g2)" opacity=".35"/>
          <path d="M70 52 C 110 52, 130 70, 150 98" fill="none" stroke="#7aa8ff" stroke-width="4" stroke-dasharray="7 7" stroke-linecap="round"/>
          <path d="M150 98 l-13 -3 l10 -9 z" fill="#7aa8ff"/>
          <rect x="140" y="92" width="44" height="30" rx="6" fill="url(#g2)"/>
          <path d="M160 104 l0 26 l7 -6 l5 11 l5 -2 l-5 -11 l9 0 z" fill="#fff" stroke="#0a0d1a" stroke-width="2"/>
          <defs><linearGradient id="g2" x1="0" x2="1"><stop offset="0" stop-color="#5ef2d6"/><stop offset="1" stop-color="#7aa8ff"/></linearGradient></defs>
        </svg>
        <b><span class="num">2</span>Drag it off the page</b>
        <small>Move it out of the browser, onto your desktop.</small>
      </div>
      <div class="step">
        <svg viewBox="0 0 200 130" aria-hidden="true">
          <rect x="6" y="8" width="188" height="114" rx="10" fill="#164a7a"/>
          <path d="M6 96 Q 60 70 110 92 T 194 84 L194 112 Q194 122 184 122 L16 122 Q6 122 6 112 z" fill="#1f6f63"/>
          <rect x="20" y="22" width="26" height="22" rx="4" fill="#e9c46a"/><rect x="20" y="18" width="12" height="6" rx="2" fill="#e9c46a"/>
          <rect x="20" y="58" width="26" height="22" rx="4" fill="#e9c46a"/><rect x="20" y="54" width="12" height="6" rx="2" fill="#e9c46a"/>
          <rect x="90" y="28" width="40" height="40" rx="10" fill="url(#g3)"/>
          <text x="110" y="55" text-anchor="middle" font-size="18" font-weight="800" fill="#0a0d1a" font-family="system-ui, sans-serif">LS</text>
          <text x="110" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="system-ui, sans-serif">LS Arcade</text>
          <circle cx="132" cy="30" r="9" fill="#28c840"/><path d="M127 30 l4 4 l6 -7" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
          <defs><linearGradient id="g3" x1="0" x2="1"><stop offset="0" stop-color="#5ef2d6"/><stop offset="1" stop-color="#c08bff"/></linearGradient></defs>
        </svg>
        <b><span class="num">3</span>Let go on the desktop</b>
        <small>A shortcut appears. Double-click it to play!</small>
      </div>
    </div>
  </section>

  <section class="card">
    <h2>Can't drag it? Do one of these instead</h2>
    <div class="other">
      <div><b>Bookmark it</b><br>Open the new site, then press <kbd>Ctrl</kbd> + <kbd>D</kbd> (<kbd>&#8984;</kbd> + <kbd>D</kbd> on a Mac). This works on Chromebooks too.</div>
      <div><b>Install it as an app</b><br>On the new site, click the install icon at the right end of the address bar, or open the browser menu and choose <i>Install</i>.</div>
    </div>
  </section>

  <section class="card acct">
    <div class="x">&#128100;</div>
    <div><b>You'll need to make a new account</b>
      <p>Old accounts don't carry over to the new site. When you get there, click <i>Create account</i> and sign up again. You can pick the same username if nobody else has taken it yet, so be quick!</p></div>
  </section>

  <section class="card warn">
    <div class="x">&#9888;&#65039;</div>
    <div><b>Don't use this old link anymore.</b>
      <p>This address (<span class="old" id="old"></span>) is being switched off. Tell your friends the new link too!</p></div>
  </section>
</main>
<script>
  document.getElementById('old').textContent = location.host;
  document.getElementById('copy').addEventListener('click', function () {
    var b = this, u = document.getElementById('link').href;
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'Copied!'; }, function () { prompt('Copy this link:', u); });
    setTimeout(function () { b.textContent = 'Copy link'; }, 2000);
  });
</script>
</body>
</html>`;
}

module.exports = { movedPage };

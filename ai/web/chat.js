// The parts of the AI page that need no browser, so test/ai.test.js can check them.

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// inline code is taken out first, so ** and * inside it are left alone
const inline = s => esc(s).split(/(`[^`]+`)/).map((p, i) => i % 2 ? `<code>${p.slice(1, -1)}</code>`
  : p.replace(/\*\*(?=\S)(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*(?=[^\s*])([^*]+?)\*(?![*\w])/g, '$1<i>$2</i>')).join('');

/** The bit of Markdown that chat models write, as HTML. Everything is escaped first; links and pictures stay as text. */
export function toHtml(md) {
  const out = []; let list = '', para = [];
  const endPara = () => { if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; };
  const endList = () => { if (list) out.push(`</${list}>`); list = ''; };
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let m;
    if (/^\s*```/.test(l)) {
      const code = []; while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
      endPara(); endList(); out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if ((m = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)/.exec(l))) {
      const kind = m[1] ? 'ul' : 'ol'; endPara();
      if (list !== kind) { endList(); out.push(kind === 'ol' ? `<ol start="${+m[2]}">` : '<ul>'); list = kind; }
      out.push(`<li>${inline(m[3])}</li>`);
    } else if ((m = /^#{1,6}\s+(.*)/.exec(l))) { endPara(); endList(); out.push(`<h3>${inline(m[1])}</h3>`); }
    else if (!l.trim()) endPara();
    else { endList(); para.push(l); }
  }
  endPara(); endList();
  return out.join('');
}

/** The newest messages that fit in `room` characters. Always keeps the last one, and starts with something the person said. */
export function fit(messages, room) {
  let i = messages.length - 1, used = messages[i].content.length;
  while (i > 0 && used + messages[i - 1].content.length <= room) used += messages[--i].content.length;
  while (i < messages.length - 1 && messages[i].role !== 'user') i++;
  return messages.slice(i);
}

/** Seconds a typical question (300 tokens in, 150 out) takes at these speeds: the graphics chip and processor are compared on this. */
export const typicalSeconds = t => 300 / t.prompt_per_second + 150 / t.predicted_per_second;

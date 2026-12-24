// The AI's model file, 2.6 GB. A static asset can be 25 MB at most, so the file is cut into 16 MB pieces,
// which are the static assets of a second Worker, "ls-arcade-ai" (cf/ai-model/upload.sh). This joins them again.
// Browsers fetch it in 32 MB ranges (two whole pieces) and check each one against the ETag, so ranges must be exact.
const PATH = '/ai/gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf', SIZE = 2620370976, PIECE = 16 * 1024 * 1024;
const ETAG = '"e531007218dfab990486a5de7676a6932d6ea8dea233d1f698d7c21cf8a16889"'; // sha256 of the whole file

function aiFile(request, store, size = SIZE, piece = PIECE) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const headers = { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes', ETag: ETAG, 'Cache-Control': 'public, max-age=31536000, immutable, no-transform', 'X-Content-Type-Options': 'nosniff' };
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || ''), start = m ? +m[1] : 0;
  const end = Math.min(m && m[2] ? +m[2] : Infinity, size - 1) + 1;
  if (end <= start) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  headers['Content-Length'] = String(end - start);
  if (m) headers['Content-Range'] = `bytes ${start}-${end - 1}/${size}`;
  const init = { status: m ? 206 : 200, headers };
  if (request.method === 'HEAD') return new Response(null, init);

  const { readable, writable } = new FixedLengthStream(end - start);
  (async () => {
    for (let i = Math.floor(start / piece); i * piece < end; i++) {
      const at = i * piece, from = Math.max(start - at, 0), to = Math.min(end - at, piece);
      const res = await store.fetch(`https://ai${PATH.slice(3)}.${String(i).padStart(3, '0')}`);
      if (!res.ok) throw new Error(`AI model piece ${i}: HTTP ${res.status}`);
      if (from === 0 && at + to === Math.min(at + piece, size)) { await res.body.pipeTo(writable, { preventClose: true }); continue; }
      const w = writable.getWriter();
      await w.write(new Uint8Array(await res.arrayBuffer()).subarray(from, to));
      w.releaseLock();
    }
    await writable.close();
  })().catch(e => writable.abort(e).catch(() => {})); // a failed piece or a visitor who left: the browser retries
  return new Response(readable, init);
}

module.exports = { PATH, aiFile };

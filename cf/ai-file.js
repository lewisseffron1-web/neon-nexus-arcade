// The AI's model file, 2.6 GB. It is too big for a static asset (25 MB), so it lives in the R2 bucket "ls-arcade-ai".
// Browsers fetch it in pieces and check each one against the ETag, so ranges must be exact.
const PATH = '/ai/gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf';

async function aiFile(request, bucket) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const key = PATH.slice(4), whole = await bucket.head(key);
  if (!whole) return new Response('Not found', { status: 404 });
  const headers = { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes', ETag: whole.httpEtag, 'Cache-Control': 'public, max-age=31536000, immutable, no-transform', 'X-Content-Type-Options': 'nosniff' };
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || ''), start = m ? +m[1] : 0;
  const end = Math.min(m && m[2] ? +m[2] : Infinity, whole.size - 1), length = end - start + 1;
  if (length <= 0) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${whole.size}` } });
  headers['Content-Length'] = String(length);
  if (m) headers['Content-Range'] = `bytes ${start}-${end}/${whole.size}`;
  const body = request.method === 'HEAD' ? null : (await bucket.get(key, { range: { offset: start, length } }))?.body;
  return new Response(body, { status: m ? 206 : 200, headers });
}

module.exports = { PATH, aiFile };

'use strict';
/**
 * Things the hosting platform provides, so the same code runs on Node (Render, local) and on
 * Cloudflare. Repeating timers and start-up work are registered here and only begin when the
 * host calls start(): Cloudflare does not allow timers or network calls while a module loads.
 */
const jobs = [];
let started = false;
const host = {
  onStart(fn) { if (started) fn(); else jobs.push(fn); },
  every(ms, fn) { host.onStart(() => { const t = setInterval(fn, ms); if (t && t.unref) t.unref(); }); },
  async start() { if (started) return; started = true; for (const fn of jobs.splice(0)) await fn(); },
  // overridden by the Cloudflare entry
  restart() { setTimeout(() => process.exit(0), 600); },
  // set at build time for the Cloudflare bundle (wrangler.toml [define])
  platform: process.env.NN_PLATFORM === 'cf' ? 'cf' : 'node'
};
module.exports = host;

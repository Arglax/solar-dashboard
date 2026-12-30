// Home collector: serves the dashboard to this computer only, saves readings, and imports iSolarCloud exports.
//   node collector/server.mjs [--port 8850] [--data D:/SolarHome] [--exports C:/Users/me/Downloads] [--host 192.168.1.50]
import http from 'node:http'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { readFile, writeFile, appendFile, mkdir, readdir, stat, rename } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Inverter, identify, sample } from './modbus.mjs';
import { readReport, hoursFromPower, mergeHours } from '../js/engine/ingest.js';
import { createShare } from './share.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png' };
const PUBLIC = /^\/(index\.html|css\/[\w.-]+|icons\/[\w.-]+|js\/[\w./-]+|data\/[\w.-]+)$/;
const readJson = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const save = async (f, v) => { await writeFile(f + '.tmp', JSON.stringify(v)); await rename(f + '.tmp', f); };   // a crash never leaves half a file

export async function createCollector({ dir, exports: exportDirs = [], host, invPort = 502, everyMs = 10000, site, api, log = console.log }) {
  await mkdir(dir, { recursive: true });
  const F = n => path.join(dir, n), cfg = await readJson(F('config.json'), {}); if (host) cfg.host = host;
  let inv = null, live = null, error = null, bucket = [], bucketKey = null, busy = Promise.resolve();
  const locked = f => (busy = busy.then(f, f)), key5 = t => t.slice(0, 14) + String(Math.floor(+t.slice(14, 16) / 5) * 5).padStart(2, '0') + ':00';
  const mean = (a, k) => { const v = a.map(k).filter(n => n != null); return v.length ? +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(1) : null; };

  async function flush() {
    if (bucket.length < 5) { bucket = []; return; }                    // too few readings to stand for five minutes
    const b = bucket, r = { t: bucketKey, pv: mean(b, x => x.pv), grid: mean(b, x => x.grid), battery: mean(b, x => x.battery), load: mean(b, x => x.load), soc: b.at(-1).soc, acMin: Math.min(...b.map(x => x.acVolts)), acMax: Math.max(...b.map(x => x.acVolts)), s: [0, 1, 2].map(j => mean(b, x => (x.v[j] ?? 0) * (x.i[j] ?? 0))), i: [0, 1, 2].map(j => mean(b, x => x.i[j])), soh: b.at(-1).soh, batteryTempC: b.at(-1).batteryTempC };
    bucket = []; await locked(() => appendFile(F(`readings-${r.t.slice(0, 7)}.jsonl`), JSON.stringify(r) + '\n'));
  }
  async function poll() {
    if (!cfg.host) return;
    try { inv ??= new Inverter(cfg.host, cfg.port ?? invPort, 1); live = { ok: true, at: new Date().toISOString(), ...await sample(inv) }; live.at = live.t; error = null;
      const k = key5(live.t); if (bucketKey && k !== bucketKey) await flush(); bucketKey = k; bucket.push(live); } catch (e) { error = e.message; live = null; inv?.close(); inv = null; }
  }
  async function readings() {
    const out = [], seen = new Map(); for (const f of (await readdir(dir)).filter(n => /^readings-\d{4}-\d\d\.jsonl$/.test(n)).sort()) for (const l of (await readFile(F(f), 'utf8')).split('\n')) { if (!l) continue; try { const r = JSON.parse(l); seen.set(r.t, r); } catch { /* a line cut by a power loss is skipped */ } }
    out.push(...seen.values()); return out;
  }
  async function home() {
    return locked(async () => { const h = await readJson(F('home.json'), { settings: {}, hours: [] }), rs = await readings(); return { ...h, hours: mergeHours(h.hours, hoursFromPower(rs)), info: { inverterHost: cfg.host ?? null, model: cfg.model ?? null, error } }; });
  }
  async function importExports() {
    const seen = await readJson(F('imported.json'), {}); let added = 0;
    for (const d of exportDirs) for (const n of await readdir(d).catch(() => [])) {
      if (!/^Daily report_.*\.csv$/i.test(n)) continue; const f = path.join(d, n), st = await stat(f), id = `${n}|${st.size}|${Math.round(st.mtimeMs)}`; if (seen[id] || Date.now() - st.mtimeMs < 3000) continue;
      try { const r = readReport(await readFile(f, 'utf8')); if (r.kind === 'power') { const hs = hoursFromPower(r.records); await locked(async () => { const h = await readJson(F('home.json'), { settings: {}, hours: [] }); h.hours = mergeHours(h.hours, hs); await save(F('home.json'), h); }); added += hs.length; seen[id] = hs.length; } else seen[id] = 0; } catch (e) { seen[id] = e.message; }
    }
    await save(F('imported.json'), seen); if (added) log(`Imported ${added} hours from iSolarCloud exports`); return added;
  }
  const tryHost = h => new Promise(ok => { const s = net.connect({ host: h, port: invPort }); const end = v => { s.destroy(); ok(v); }; s.setTimeout(500, () => end(false)); s.once('connect', () => end(true)); s.once('error', () => end(false)); });
  async function find(hosts = homeHosts()) {
    if (!hosts.length) return { error: 'This computer is not on a home network right now.' };
    const open = []; for (let i = 0; i < hosts.length; i += 48) open.push(...(await Promise.all(hosts.slice(i, i + 48).map(async h => await tryHost(h) && h))).filter(Boolean));
    for (const h of open) { const t = new Inverter(h, invPort, 1, 4000); try { const id = await identify(t); if (id.model) { Object.assign(cfg, { host: h, model: id.model }); await save(F('config.json'), cfg); inv?.close(); inv = null; return { found: { host: h, model: id.model } }; } } catch { /* another device */ } finally { t.close(); } }
    return { error: 'No Sungrow inverter answered on this network. Check that you are on your home Wi-Fi.' };
  }
  const share = createShare({ cfg, saveCfg: () => save(F('config.json'), cfg), home, live: () => live, site, api });
  const server = http.createServer(async (q, r) => {
    const send = (c, b, type = 'application/json; charset=utf-8') => { r.writeHead(c, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); r.end(b); }, json = (c, v) => send(c, JSON.stringify(v));
    try {
      const port = server.address().port, hostOk = [`localhost:${port}`, `127.0.0.1:${port}`].includes(q.headers.host); if (!hostOk) return json(403, { error: 'Open this page on the computer that runs it.' });
      const p = new URL(q.url, 'http://x').pathname;
      const act = { '/api/find': find, '/api/share/on': share.on, '/api/share/off': share.off }[p];
      if (act) { if (q.method !== 'POST' || q.headers['content-type'] !== 'application/json' || q.headers.origin !== `http://${q.headers.host}`) return json(405, { error: 'Not allowed.' }); q.resume(); return json(200, await act()); }
      if (q.method !== 'GET' && q.method !== 'HEAD') return json(405, { error: 'Not allowed.' });
      if (p === '/api/home') return json(200, await home()); if (p === '/api/share') return json(200, share.status()); if (p === '/api/live') return live ? json(200, live) : json(200, { ok: false, error: error ?? 'not connected' });
      const f = p === '/' ? '/index.html' : p; if (!PUBLIC.test(f) || f.includes('..')) return json(404, { error: 'Not found.' });
      send(200, await readFile(path.join(ROOT, f)), MIME[path.extname(f)] ?? 'application/octet-stream');
    } catch (e) { if (e.code === 'ENOENT') json(404, { error: 'Not found.' }); else { log('Request failed:', e.message); json(500, { error: 'The collector had a problem. See its window for details.' }); } }
  });
  let stopped = false; const timers = []; const every = (ms, f) => { const go = async () => { if (stopped) return; try { await f(); } catch (e) { log(e.message); } if (!stopped) timers.push(setTimeout(go, ms)); }; go(); };
  return { server, share, find, poll, flush, home, importExports, cfg, start: port => new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => { every(everyMs, poll); every(60000, importExports); every(60000, () => share.push()); ok(server.address().port); }); }), stop: async () => { stopped = true; timers.forEach(clearTimeout); inv?.close(); await new Promise(r => server.close(r)); } };
}
// Only ordinary home address ranges, only this computer's own /24, never virtual adapters.
export function homeHosts(ifs = os.networkInterfaces()) {
  const out = new Set(); for (const [name, as] of Object.entries(ifs)) { if (/virtual|vmware|vethernet|vbox|hyper-v|wsl|docker|tailscale|zerotier|loopback/i.test(name)) continue; for (const a of as) { if (a.family !== 'IPv4' || a.internal || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address) || /^192\.168\.(56|137)\./.test(a.address)) continue; const b = a.address.split('.').slice(0, 3).join('.'); for (let i = 1; i < 255; i++) if (`${b}.${i}` !== a.address) out.add(`${b}.${i}`); } } return [...out];
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  const c = await createCollector({ dir: arg('data', path.join(os.homedir(), 'SolarHome')), exports: [arg('exports', path.join(os.homedir(), 'Downloads'))], host: arg('host'), site: arg('site') });
  try { const p = await c.start(+arg('port', 8850)); console.log(`Dashboard: http://localhost:${p}`); } catch (e) { console.error(e.code === 'EADDRINUSE' ? 'That port is in use. The collector may already be running.' : e.message); process.exit(1); }
}

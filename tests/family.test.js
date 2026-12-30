import test from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import os from 'node:os';
import { readFile, readdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { seal, open, newKey, parseLink, tokenOf } from '../js/engine/sealed.js';
import { createShare } from '../collector/share.mjs'; import { createCollector } from '../collector/server.mjs'; import { qr } from '../js/qr.js';

test('only the right key and the right file name open a locked file', async () => {
  const k = newKey(), v = { a: [1, 'ñ', null], big: 'x'.repeat(1e5) }, s = await seal('home', v, k); assert.match(k, /^[A-Za-z0-9_-]{43}$/); assert.deepEqual(await open('home', s, k), v); assert.ok(s.length < 2000);
  await assert.rejects(open('home', s, newKey())); await assert.rejects(open('now', s, k)); const i = 30, bad = s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1); await assert.rejects(open('home', bad, k)); assert.notEqual(s, await seal('home', v, k));
});
test('family links: whole links work, anything else is refused', () => {
  const f = { owner: 'Some-One', id: 'a'.repeat(32), key: newKey() }, t = tokenOf(f); assert.deepEqual(parseLink(`https://x.example/#/join/${t}`), f); assert.deepEqual(parseLink(` ${t} `), f); assert.deepEqual(parseLink('#/join/' + t), f);
  for (const bad of ['', null, t.slice(0, -1), t + 'a', t.replace('Some-One', '../x'), 'https://x.example/' + t]) assert.equal(parseLink(bad), null, String(bad));
});
function fakeGitHub() { const calls = [], store = {}; return { calls, store, api: async (m, p, b) => { calls.push([m, p, b]); if (m === 'POST') { Object.assign(store, b.files); return { id: 'b'.repeat(32), owner: { login: 'Someone' } }; } if (m === 'PATCH') Object.assign(store, b.files); if (m === 'DELETE') for (const k in store) delete store[k]; return {}; } }; }
test('sharing is off until asked, sends only locked files, respects the pace, and stops', async () => {
  const g = fakeGitHub(), cfg = { host: '192.168.7.7' }; let t = 1e12, live = { ok: true, at: 'x', pv: 4321 }, home = { settings: { kwp: 5 }, hours: [{ t: '2026-01-01 00:00', pv: 1, load: 2, buy: 1, sell: 0, soc: 50 }], info: { inverterHost: '192.168.7.7' } };
  const s = createShare({ cfg, saveCfg: async () => {}, home: async () => home, live: () => live, api: g.api, now: () => t });
  assert.equal(await s.push(), false); assert.equal(g.calls.length, 0); const on = await s.on(); assert.equal(on.on, true); assert.equal(g.calls[0][2].public, false); const f = parseLink(on.link); assert.ok(f);
  assert.ok(!JSON.stringify(g.calls).includes(f.key)); assert.ok(!/4321|192\.168|2026-01-01/.test(JSON.stringify(g.calls)));
  const h = await open('home', g.store['home.txt'].content, f.key); assert.equal(h.hours[0][1], 1); assert.ok(!JSON.stringify(h).includes('192.168')); assert.equal((await open('now', g.store['now.txt'].content, f.key)).live.pv, 4321);
  t += 5 * 60e3; assert.equal(await s.push(), false); t += 6 * 60e3; assert.equal(await s.push(), true); assert.deepEqual(Object.keys(g.calls.at(-1)[2].files), ['now.txt']);
  live = null; t += 3600e3; assert.equal(await s.push(), false, 'unchanged history is not sent again'); home = { ...home, hours: [...home.hours, { ...home.hours[0], t: '2026-01-01 01:00' }] }; assert.equal(await s.push(), true); assert.deepEqual(Object.keys(g.calls.at(-1)[2].files), ['home.txt']);
  assert.equal((await s.off()).on, false); assert.equal(g.calls.at(-1)[0], 'DELETE'); assert.equal(cfg.share, undefined);
});
test('a failed start leaves sharing off; a failed update is tried again', async () => {
  const cfg = {}, bad = { api: async () => { throw new Error('no net'); } }, base = { cfg, saveCfg: async () => {}, home: async () => ({ hours: [] }), live: () => null, now: () => 1e12 };
  const r = await createShare({ ...base, ...bad }).on(); assert.equal(r.on, false); assert.equal(r.error, 'no net'); assert.equal(cfg.share, undefined);
  cfg.share = { id: 'c'.repeat(32), owner: 'x', key: newKey() }; const s = createShare({ ...base, ...bad }); assert.equal(await s.push(), false); assert.equal(s.status().error, 'no net'); assert.equal(cfg.share.homeAt, undefined);
});
test('only this page can turn sharing on or off', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'solar-')); await writeFile(path.join(dir, 'home.json'), JSON.stringify({ settings: {}, hours: [] })); const g = fakeGitHub(), c = await createCollector({ dir, api: g.api, log() {} }), port = await c.start(0), u = `http://127.0.0.1:${port}`;
  try { const go = (p, o) => fetch(u + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: o }, body: '{}' }); assert.equal((await go('/api/share/on', 'https://evil.example')).status, 405); assert.equal((await fetch(u + '/api/share/on')).status, 405); assert.equal(g.calls.length, 0);
    assert.equal((await (await go('/api/share/on', u)).json()).on, true); assert.equal((await (await fetch(u + '/api/share')).json()).on, true); assert.ok(!JSON.stringify(await (await fetch(u + '/api/home')).json()).includes('key')); assert.equal((await (await go('/api/share/off', u)).json()).on, false);
  } finally { await c.stop(); await rm(dir, { recursive: true, force: true }); }
});
test('the offline list names every site file', async () => {
  const root = new URL('../', import.meta.url), src = await readFile(new URL('sw.js', root), 'utf8'), list = Function(`${src.slice(src.indexOf('const FILES'), src.indexOf("addEventListener('install'"))}; return FILES`)().filter(f => f !== './').sort(), real = ['manifest.webmanifest'];
  for (const d of ['css', 'data', 'icons', 'js', 'js/engine', 'js/views']) for (const e of await readdir(new URL(d + '/', root), { withFileTypes: true })) if (e.isFile()) real.push(`${d}/${e.name}`); assert.deepEqual(list, real.sort());
});
test('QR code has the right size and finder corners', () => { const m = qr('https://arglax.github.io/solar-dashboard/#/join/Arglax.' + 'a'.repeat(32) + '.' + 'b'.repeat(43)); assert.equal(m.length, 49); for (const [y, x] of [[0, 0], [0, 42], [42, 0]]) assert.ok(m[y].slice(x, x + 7).every(Boolean)); assert.throws(() => qr('x'.repeat(400))); });

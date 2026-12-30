import test from 'node:test'; import assert from 'node:assert/strict'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { mkdtemp, writeFile, rm, utimes } from 'node:fs/promises';
import { Inverter, identify, sample, s32, u32, s16 } from '../collector/modbus.mjs';
import { createCollector, homeHosts } from '../collector/server.mjs';

const asked = [];
function fake() {                       // behaves like a WiNet: registers 5214 and 13050 refused, answers split in two packets
  const R = new Map(Object.entries({ 5000: 0xD29, 5001: 80, 5011: 2085, 5012: 94, 5013: 2520, 5014: 98, 5015: 401, 5016: 0, 5017: 4500, 5018: 0, 5019: 2414, 13008: 1200, 13009: 0, 13010: 0xFFFF - 249, 13011: 0xFFFF, 13020: 517, 13023: 655, 13024: 1000, 13025: 300 }).map(([k, v]) => [+k, v]));
  return new Promise(ok => { const s = net.createServer(c => { c.on('error', () => {}); c.on('data', q => { const fn = q[7], reg = q.readUInt16BE(8) + 1, n = q.readUInt16BE(10); asked.push(fn); const head = Buffer.from(q.subarray(0, 8));
    if (reg === 5214 || reg === 13050) { head.writeUInt16BE(3, 4); head[7] = 0x84; return c.write(Buffer.concat([head, Buffer.from([2])])); }
    const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeUInt16BE(R.get(reg + i) ?? 0, i * 2); head.writeUInt16BE(3 + n * 2, 4); const m = Buffer.concat([head, Buffer.from([n * 2]), b]); c.write(m.subarray(0, 11)); setTimeout(() => c.write(m.subarray(11)), 5); }); }); s.listen(0, '127.0.0.1', () => ok(s)); });
}
test('number formats from the protocol document', () => { assert.equal(s16(0xFFFF), -1); assert.equal(u32(1, 2), 131073); assert.equal(s32(0xFFFF, 0xFFFF), -1); assert.equal(s32(0xFFFF, 0x7FFF), null); });
test('reads a full sample, balances it and only ever uses the read command', async () => {
  const s = await fake(), inv = new Inverter('127.0.0.1', s.address().port); try {
    assert.equal((await identify(inv)).model, 'MG8RL'); const r = await sample(inv, new Date(2026, 11, 31, 9, 4, 5));
    assert.equal(r.t, '2026-12-31 09:04:05'); assert.equal(r.pv, 4500); assert.equal(r.grid, 250); assert.equal(r.load, 1200); assert.equal(r.battery, 1200 - 4500 - 250); assert.equal(r.pv + r.grid + r.battery, r.load); assert.equal(r.soc, 65.5); assert.deepEqual(r.v, [208.5, 252, 40.1]); assert.equal(r.faults, null); assert.deepEqual([...new Set(asked)], [4]);
  } finally { inv.close(); s.close(); }
});
test('collector: import, live data, and requests from elsewhere refused', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'solar-')), ex = path.join(dir, 'dl'), s = await fake(); const { mkdir } = await import('node:fs/promises'); await mkdir(ex);
  const rows = Array.from({ length: 24 }, (_, i) => `2026-01-02 ${String(10 + (i / 12 | 0)).padStart(2, '0')}:${String(i % 12 * 5).padStart(2, '0')}:00,3000,0,-2000,1000,50`), f = path.join(ex, 'Daily report_X_1.csv'); await writeFile(f, 'Time,PV(W),Grid(W),Battery(W),Load(W),Battery SOC(%)\n' + rows.join('\n')); await utimes(f, new Date(0), new Date(0));
  const c = await createCollector({ dir, exports: [ex], host: '127.0.0.1', invPort: s.address().port, everyMs: 1e6, log() {} }); const port = await c.start(0), u = `http://127.0.0.1:${port}`;
  try {
    await c.importExports(); await c.poll(); const h = await (await fetch(u + '/api/home')).json(); assert.equal(h.hours.length, 2); assert.ok(Math.abs(h.hours[0].pv - 3) < 1e-9);
    assert.equal((await (await fetch(u + '/api/live')).json()).pv, 4500); assert.equal((await fetch(u + '/')).status, 200); assert.equal((await fetch(u + '/collector/server.mjs')).status, 404); assert.equal((await fetch(u + '/js/..%2fpackage.json')).status, 404);
    assert.equal((await fetch(u + '/api/find', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })).status, 405);
    const st = await new Promise(ok => { const q = net.connect(port, '127.0.0.1', () => q.write('GET /api/home HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n')); let b = ''; q.on('data', d => b += d); q.on('close', () => ok(b)); }); assert.match(st, /^HTTP\/1.1 403/);
  } finally { await c.stop(); s.close(); await rm(dir, { recursive: true, force: true }); }
});
test('looks only at real home network addresses', () => { const f = (n, a) => homeHosts({ [n]: [{ family: 'IPv4', internal: false, address: a }] }).length; assert.equal(f('Wi-Fi', '192.168.1.20'), 253); assert.equal(f('Wi-Fi', '8.8.8.8'), 0); assert.equal(f('vEthernet (WSL)', '172.20.0.1'), 0); assert.equal(f('Ethernet 3', '192.168.56.1'), 0); });

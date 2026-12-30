// Read-only Modbus TCP client for Sungrow hybrid inverters behind a WiNet-S or WiNet-S2.
// Register numbers follow Sungrow's "Communication Protocol of Residential Hybrid Inverter" V1.1.11.
// Only function 0x04 (read input registers) exists in this file. Nothing here can change a setting.
import net from 'node:net';

export const MODELS = { 0xD27: 'MG5RL', 0xD28: 'MG6RL', 0xD29: 'MG8RL', 0xD2A: 'MG10RL' };
export class Inverter {
  constructor(host, port = 502, unit = 1, timeout = 5000) { Object.assign(this, { host, port, unit, timeout, id: 0, sock: null, chain: Promise.resolve() }); }
  open() {
    if (this.sock && !this.sock.destroyed) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = net.connect({ host: this.host, port: this.port }); const t = setTimeout(() => { s.destroy(); no(new Error('no answer')); }, this.timeout);
      s.once('connect', () => { clearTimeout(t); this.sock = s; s.on('error', () => s.destroy()); ok(); }); s.once('error', e => { clearTimeout(t); no(e); });
    });
  }
  read(register, count) { const p = this.chain.then(() => this.#read(register, count)); this.chain = p.catch(() => {}); return p; }   // one request at a time
  async #read(register, count) {
    await this.open(); const id = this.id = (this.id + 1) & 0xffff, q = Buffer.alloc(12);
    q.writeUInt16BE(id, 0); q.writeUInt16BE(6, 4); q[6] = this.unit; q[7] = 4; q.writeUInt16BE(register - 1, 8); q.writeUInt16BE(count, 10);
    return new Promise((ok, no) => {
      let buf = Buffer.alloc(0); const s = this.sock, end = (f, v) => { clearTimeout(t); s.off('data', data); s.off('close', gone); if (f === no) s.destroy(); f(v); };
      const t = setTimeout(() => end(no, new Error('no answer')), this.timeout), gone = () => end(no, new Error('connection closed'));
      const data = d => { buf = Buffer.concat([buf, d]); if (buf.length < 9) return; const len = buf.readUInt16BE(4) + 6; if (buf.length < len) return;
        if (buf.readUInt16BE(0) !== id) return end(no, new Error('answer out of order')); if (buf[7] === 0x84) { clearTimeout(t); s.off('data', data); s.off('close', gone); return no(Object.assign(new Error(`register ${register} refused (${buf[8]})`), { refused: true })); }
        if (buf[7] !== 4 || buf[8] !== count * 2 || len !== 9 + count * 2) return end(no, new Error('unexpected answer')); const b = buf.subarray(9, len); end(ok, Array.from({ length: count }, (_, i) => b.readUInt16BE(i * 2))); };
      s.on('data', data); s.once('close', gone); s.write(q);
    });
  }
  close() { this.sock?.destroy(); }
}
export const u16 = v => v === 0xFFFF ? null : v;
export const s16 = v => v === 0x7FFF ? null : v > 0x7FFF ? v - 0x10000 : v;
export const u32 = (lo, hi) => { const v = hi * 65536 + lo; return v === 0xFFFFFFFF ? null : v; };       // low word comes first
export const s32 = (lo, hi) => { const v = (hi << 16 | lo) | 0; return v === 0x7FFFFFFF ? null : v; };
const x = (v, k) => v == null ? null : +(v * k).toFixed(3);

export async function identify(inv) { const [code, kw] = await inv.read(5000, 2); return { code, model: MODELS[code] ?? null, ratedKw: kw / 10 }; }
export async function sample(inv, now = new Date()) {
  const a = await inv.read(5011, 9), b = await inv.read(13000, 47), opt = async (r, n) => { try { return await inv.read(r, n); } catch (e) { if (e.refused) return null; throw e; } };
  const at = r => b[r - 13000], bp = await opt(5214, 2), f = await opt(13050, 16);
  const pv = u32(a[6], a[7]), load = s32(at(13008), at(13009)), exp = s32(at(13010), at(13011)), soc = u16(at(13023));
  if ([pv, load, exp, soc].some(v => v == null)) throw new Error('the inverter did not report solar, load, grid or battery level');
  const grid = -exp, battery = load - pv - grid, reported = bp && s32(bp[0], bp[1]);
  if (soc > 1000 || pv > 60000 || Math.abs(load) > 60000 || Math.abs(grid) > 60000) throw new Error('reading out of range, ignored');
  const p = n => String(n).padStart(2, '0'), t = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
  return { t, pv, grid, battery, load, soc: soc / 10, soh: x(u16(at(13024)), 0.1), batteryTempC: x(s16(at(13025)), 0.1), batteryVolts: x(u16(at(13020)), 0.1), acVolts: x(u16(a[8]), 0.1),
    v: [0, 2, 4].map(i => x(u16(a[i]), 0.1)), i: [1, 3, 5].map(i => x(u16(a[i]), 0.1)), running: at(13000),
    faults: f ? f.filter((_, i) => i % 2 === 0).reduce((n, lo, i) => n + ((u32(lo, f[i * 2 + 1]) ?? 0) ? 1 : 0), 0) : null,
    batteryDiffers: reported != null && Math.abs(Math.abs(reported) - Math.abs(battery)) > 200 + 0.15 * Math.abs(battery) };
}

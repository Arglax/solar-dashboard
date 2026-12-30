// QR code (ISO 18004), text up to 213 bytes, medium error correction. Returns rows of true (dark) and false.
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346], EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const mul = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11D); r ^= ((b >>> i) & 1) * a; } return r; };
function generator(n) { const g = Array(n).fill(0); g[n - 1] = 1; let root = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1]; } root = mul(root, 2); } return g; }
function remainder(data, g) { const r = Array(g.length).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; }

function codewords(bytes, v) {
  const cap = TOTAL[v - 1] - EC[v - 1] * BLOCKS[v - 1], bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0xEC; data.length < cap; p ^= 0xEC ^ 0x11) data.push(p);
  const nb = BLOCKS[v - 1], short = Math.floor(cap / nb), long = cap % nb, g = generator(EC[v - 1]), parts = []; let at = 0;
  for (let i = 0; i < nb; i++) { const d = data.slice(at, at += short + (i >= nb - long ? 1 : 0)); parts.push([d, remainder(d, g)]); }
  const out = []; for (const k of [0, 1]) for (let i = 0; i < short + 1 + EC[v - 1]; i++) for (const p of parts) if (i < p[k].length) out.push(p[k][i]); return out;
}
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)], v = TOTAL.findIndex((t, i) => t - EC[i] * BLOCKS[i] >= bytes.length + (i < 9 ? 2 : 3)) + 1; if (!v) throw new Error('Too long for a QR code.');
  const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(false)), fixed = Array.from({ length: n }, () => Array(n).fill(false));
  const set = (x, y, d) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = !!d; fixed[y][x] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  const A = ALIGN[v - 1], e = A.length - 1; A.forEach((cx, i) => A.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === e) || (i === e && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  const format = mask => { let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((mask << 10) | r) ^ 0x5412, bit = i => (b >>> i) & 1;   // medium correction is 00
    for (let i = 0; i < 6; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i)); set(8, n - 8, 1); };
  format(0); if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const x = n - 11 + i % 3, y = Math.floor(i / 3); set(x, y, (b >>> i) & 1); set(y, x, (b >>> i) & 1); } }
  const cw = codewords(bytes, v); let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let s = 0; s < n; s++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - s : s; if (!fixed[y][x] && k < cw.length * 8) { m[y][x] = !!((cw[k >>> 3] >>> (7 - (k & 7))) & 1); k++; } } }
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = i => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && M[i](x, y) === 0) m[y][x] = !m[y][x]; };
  const score = () => { let p = 0, dark = 0; const run = at => { for (let a = 0; a < n; a++) { let c = 1, s = ''; for (let b = 0; b < n; b++) { s += +at(a, b); if (b && at(a, b) === at(a, b - 1)) { if (++c === 5) p += 3; else if (c > 5) p++; } else c = 1; } for (const w of ['10111010000', '00001011101']) for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) p += 40; } };
    run((a, b) => m[a][b]); run((a, b) => m[b][a]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3; } return p + Math.floor(Math.abs(dark * 20 / (n * n) - 10)) * 10; };
  let best = 0, low = Infinity; for (let i = 0; i < 8; i++) { flip(i); format(i); const s = score(); if (s < low) { low = s; best = i; } flip(i); } flip(best); format(best); return m;
}
export function qrSvg(text, label) { const m = qr(text), n = m.length + 8; return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path fill="#000" d="${m.flatMap((r, y) => r.map((d, x) => d ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')}"/></svg>`; }

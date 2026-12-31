// Small SVG charts: stacked bars and lines, with tooltips, click, keyboard and series highlighting.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let tip;
export function showTip(html, x, y, below = y + 10) {
  tip ??= Object.assign(document.createElement('div'), { className: 'tip' }); tip.setAttribute('role', 'status');
  const box = document.querySelector('dialog[open]') ?? document.body; if (tip.parentNode !== box) box.append(tip);      // an open dialog covers everything outside it
  tip.innerHTML = html; tip.classList.add('on'); const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x + 14)) + 'px'; tip.style.top = (y - r.height - 10 < 8 ? below + 8 : y - r.height - 10) + 'px';
}
export const hideTip = () => tip?.classList.remove('on');
addEventListener('scroll', hideTip, { passive: true });
export const nice = m => { const e = 10 ** Math.floor(Math.log10(m || 1)), f = m / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 8 ? 8 : 10) * e; };

function hits(svg, n, box, tipFor, onPick, sel) {
  svg.querySelectorAll('.hit').forEach(el => {
    const i = +el.dataset.i;
    const at = () => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.35]; };
    el.onpointermove = e => showTip(tipFor(i), e.clientX, e.clientY); el.onpointerleave = hideTip;
    el.onfocus = () => showTip(tipFor(i), ...at()); el.onblur = hideTip;
    if (onPick) el.onclick = () => { hideTip(); onPick(i); };
    el.onkeydown = e => {
      if (onPick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPick(i); }
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); svg.querySelector(`.hit[data-i="${i + d}"]`)?.focus(); }
    };
  });
}
const hitRects = (n, L, bw, H, label, sel) => Array.from({ length: n }, (_, i) => `<rect class="hit${sel === i ? ' sel' : ''}" data-i="${i}" x="${L + bw * i}" y="0" width="${bw}" height="${H}" tabindex="${i === (sel ?? 0) ? 0 : -1}" role="button" aria-label="${esc(label(i))}"/>`).join('');

export function stacked(svg, { rows, parts, label, every = 1, tip: tipFor, onPick, top, selected, height = 250, hidden = new Set(), width }) {
  const W = width ?? Math.max(300, svg.parentElement.clientWidth - 0), H = height, L = 38, B = 28, U = top ? 26 : 12, bw = (W - L) / rows.length;
  const shown = parts.filter(p => !hidden.has(p.k)), max = nice(Math.max(0.1, ...rows.map(r => shown.reduce((a, p) => a + Math.max(0, r[p.k]), 0))) * 1.02), y = v => U + (H - B - U) * (1 - v / max);
  let o = ''; for (let g = 0; g <= 4; g++) { const v = max * g / 4; o += `<line class="ln" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>`; }
  const w = Math.min(bw - Math.min(3, bw * 0.25), 46);
  rows.forEach((r, i) => { let a = 0; const x = L + bw * i + (bw - w) / 2;
    shown.forEach(p => { const v = Math.max(0, r[p.k]); if (v < 0.005) return; const h = (H - B - U) * v / max; o += `<rect data-s="${p.k}" x="${x}" y="${y(a + v)}" width="${w}" height="${Math.max(0.8, h - (h > 4 ? 1.5 : 0))}" rx="2" fill="var(${p.c})"/>`; a += v; });
    if (top) o += `<text class="v" x="${x + w / 2}" y="${y(a) - 7}" text-anchor="middle">${esc(top(i))}</text>`;
    if (i % every === 0) o += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(label(i))}</text>`; });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = o + hitRects(rows.length, L, bw, H - B, label, selected); hits(svg, rows.length, null, tipFor, onPick);
}
export function lines(svg, { n, series, label, every = 1, tip: tipFor, onPick, height = 220, unit = '', min = 0, max, hidden = new Set(), selected, band }) {
  const W = Math.max(300, svg.parentElement.clientWidth), H = height, L = 44, B = 28, U = 12, bw = (W - L) / n, live = series.filter(s => !hidden.has(s.k));
  const all = live.flatMap(s => s.v).filter(v => v != null), top = max ?? nice(Math.max(...all, 0.1) * 1.02), y = v => U + (H - B - U) * (1 - (v - min) / (top - min)), x = i => L + bw * (i + 0.5);
  let o = ''; if (band) o += `<rect x="${L}" width="${W - L}" y="${y(band[1])}" height="${y(band[0]) - y(band[1])}" fill="var(--good-bg)"/>`;
  for (let g = 0; g <= 4; g++) { const v = min + (top - min) * g / 4; o += `<line class="ln" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}${unit}</text>`; }
  for (let i = 0; i < n; i += every) o += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(label(i))}</text>`;
  live.forEach(s => { let d = '', pen = false; s.v.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; }); o += `<path data-s="${s.k}" d="${d}" fill="none" stroke="var(${s.c})" stroke-width="2.4" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="6 5"' : ''}/>`; });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = o + hitRects(n, L, bw, H - B, label, selected); hits(svg, n, null, tipFor, onPick);
}
// Hover or focus a legend item to highlight its series; press it to hide or show it.
export function legend(el, svg, items, hidden, redraw) {
  el.innerHTML = items.map(p => `<button type="button" data-k="${p.k}" aria-pressed="${!hidden.has(p.k)}"><i style="background:var(${p.c})"></i>${esc(p.n)}</button>`).join('');
  const mark = k => svg.querySelectorAll('[data-s]').forEach(e => e.classList.toggle('dim', !!k && e.dataset.s !== k));
  el.querySelectorAll('button').forEach(b => { const k = b.dataset.k;
    b.onpointerenter = b.onfocus = () => mark(k); b.onpointerleave = b.onblur = () => mark(null);
    b.onclick = () => { if (hidden.has(k)) hidden.delete(k); else if (hidden.size < items.length - 1) hidden.add(k); b.setAttribute('aria-pressed', !hidden.has(k)); redraw(); }; });
}

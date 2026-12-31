// The house you are planning: tap the roof to add panels, tap the stack to add batteries, and play an average day.
import { createSky } from './sky.js';
import { clock, kw, kwh } from './format.js';
import { UNIT, PANEL } from './engine/build.js';

const P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
export function buildScene(box, { onPanels, onBatteries }) {
  box.innerHTML = `<div class="stage bs"><svg class="flow" id="bs" role="img"></svg><div class="chip" id="chip"></div></div>
    <div class="steps"><div class="step" role="group" aria-label="Panels"><button data-p="-1" aria-label="Fewer panels">−</button><span class="sp"><b></b><small>panels</small></span><button data-p="1" aria-label="More panels">+</button></div>
    <div class="step" role="group" aria-label="Batteries"><button data-b="-1" aria-label="Fewer batteries">−</button><span class="sb"><b></b><small>batteries</small></span><button data-b="1" aria-label="More batteries">+</button></div></div>
    <div class="scrub"><button class="icon" id="bplay" aria-label="Play an average day"></button><input type="range" id="bhr" min="0" max="23" step="1" aria-label="Hour of the day"><output id="bhl"></output></div><p class="say" id="bsay" aria-live="off"></p><p class="say key2 m"><span><i class="a"></i>Added</span><span><i class="r"></i>Not used on an average day</span></p>`;
  const $ = q => box.querySelector(q), svg = $('#bs'), play$ = $('#bplay'); let sky = null, L = null, v = null, hour = 13, timer = null, shown = { panels: 0, units: 0 };
  box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => onPanels(+b.dataset.p)); box.querySelectorAll('[data-b]').forEach(b => b.onclick = () => onBatteries(+b.dataset.b));
  const stop = () => { clearInterval(timer); timer = null; play$.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M5 3l12 7-12 7z"/></svg>'; play$.setAttribute('aria-label', 'Play an average day'); };
  play$.onclick = () => { if (timer) return stop(); play$.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M5 3h4v14H5zM11 3h4v14h-4z"/></svg>'; play$.setAttribute('aria-label', 'Pause'); timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); hour = (hour + 1) % 24; tick(); }, 900); };
  $('#bhr').oninput = e => { stop(); hour = +e.target.value; tick(); };

  function geometry() {
    const small = box.clientWidth < 560; return small ? { small, W: 380, H: 430, sky: { top: 78, hills: 172, r: 17 }, roof: [112, 162, 218, 104], wall: 112, bat: [16, 0], pole: 362 }
      : { small, W: 780, H: 420, sky: { top: 42, hills: 150, r: 23 }, roof: [268, 112, 384, 138], wall: 140, bat: [58, 0], pole: 728 };
  }
  // The roof is a slanted sheet seen from the front: u runs along it, w runs down it.
  const roofAt = (u, w) => { const [x, y, a, h] = L.roof, lean = h * .32; return [x + lean * (1 - w) + u * (a - lean * .55 * (1 - w) * 2 + lean * .55 * (1 - w)), y + h * w]; };
  const quad = (u0, w0, u1, w1) => `M${P(...roofAt(u0, w0))}L${P(...roofAt(u1, w0))}L${P(...roofAt(u1, w1))}L${P(...roofAt(u0, w1))}Z`;
  function draw() {
    L = geometry(); const { W, H } = L, [rx, ry, rw, rh] = L.roof, base = ry + rh, foot = base + L.wall, total = Math.max(1, v.have + v.maxAdd), cols = Math.max(6, Math.ceil(total / 3)), rowsN = Math.min(3, Math.ceil(total / cols)), slots = [];
    for (let i = 0; i < total; i++) { const c = i % cols, r = Math.floor(i / cols), gx = .008, gy = .025, uw = .94 / cols, wh = .86 / 3, u = .03 + c * uw, w = .07 + r * wh; slots.push(`<path class="slot" data-i="${i}" d="${quad(u + gx, w + gy, u + uw - gx, w + wh - gy)}"/>`); }
    const win = (x, y, w, h) => `<path class="pane" fill="var(--pane)" d="M${x} ${y}h${w}v${h}h${-w}zM${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}" stroke="var(--edge)" stroke-width="1.4"/>`, wx = rx + 12, ww = rw - 24, k = L.wall / 140;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); sky?.destroy(); sky = null;
    svg.innerHTML = `<ellipse cx="${rx + rw / 2}" cy="${foot + 4}" rx="${rw * .62}" ry="12" fill="#000" opacity=".10"/>
      <g class="pole" stroke="var(--tower)" stroke-linecap="round" fill="none"><path stroke-width="${L.small ? 4 : 5}" d="M${L.pole} ${foot + 4}V${base - 60}"/><path stroke-width="3" d="M${L.pole - 20} ${base - 50}h40M${L.pole - 14} ${base - 38}h28"/></g>
      <path class="wire" d="M${L.pole - 16} ${base - 50}Q${(L.pole + wx + ww) / 2} ${base + 4} ${wx + ww} ${base + 16}"/><path class="run" id="bgrid" stroke="var(--grid)" d="M${L.pole - 16} ${base - 50}Q${(L.pole + wx + ww) / 2} ${base + 4} ${wx + ww} ${base + 16}"/>
      <path d="M${wx} ${base - 4}H${wx + ww}V${foot}H${wx}Z" fill="var(--f2)" stroke="var(--edge)"/><path d="M${wx} ${base - 4}H${wx + ww}V${base + 9}H${wx}Z" fill="#000" opacity=".08"/>
      ${win(wx + ww * .09, base + 34 * k, ww * .17, 44 * k)}${win(wx + ww * .72, base + 34 * k, ww * .19, 44 * k)}<path d="M${wx + ww * .42} ${foot}V${base + 38 * k}h${ww * .15}V${foot}Z" fill="var(--door)" stroke="var(--edge)"/><circle cx="${wx + ww * .545}" cy="${base + 90 * k}" r="2.6" fill="var(--edge)"/>
      <path d="${quad(-.02, -.03, 1.02, 1.02)}" fill="var(--roof)" stroke="var(--edge)" stroke-width="1.4"/><g id="slots">${slots.join('')}</g>
      <path class="wire" d="M${L.bat[0] + (L.small ? 80 : 142)} ${foot - 26}H${wx}"/><path class="run" id="bbat" stroke="var(--bat)" d="M${L.bat[0] + (L.small ? 80 : 142)} ${foot - 26}H${wx}"/><g id="stack"></g>`;
    sky = createSky(svg, { W, H, ...L.sky }, { onDrag: h => { stop(); if (h !== hour) { hour = h; tick(); } } }); skyDay = null;
    svg.querySelectorAll('.slot').forEach(e => { e.onclick = () => { const i = +e.dataset.i; if (i < v.have) return; onPanels(i < v.have + v.n ? -1 : 1); }; }); shown = { panels: -1, units: -1 };
  }
  let skyDay = null;
  function stack() {
    const old = Math.max(0, Math.round(v.haveKwh / UNIT)), n = old + v.m, max = 5, cols = n + (v.canAdd ? 1 : 0) > max ? 2 : 1, bw = L.small ? (cols > 1 ? 38 : 60) : (cols > 1 ? 66 : 96), bh = L.small ? 26 : 34, foot = L.roof[1] + L.roof[3] + L.wall, g = $('#stack'); let o = '';
    for (let i = 0; i < n; i++) { const c = Math.floor(i / max), r = i % max, x = L.bat[0] + c * (bw + 5), y = foot - 6 - (r + 1) * (bh + 4); o += `<g class="unit${i >= old ? ' new' : ''}${shown.units >= 0 && i >= shown.units ? ' fall' : ''}" data-u="${i}" style="animation-delay:${Math.max(0, i - Math.max(0, shown.units)) * 160}ms"><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="5" fill="var(--f1)" stroke="var(--edge)" stroke-width="1.3"/><rect class="cellbar" x="${x + 4}" y="${y + 4}" width="${bw - 8}" height="${bh - 8}" rx="3"/><rect class="fillbar" x="${x + 4}" y="${y + 4}" width="${bw - 8}" height="${bh - 8}" rx="3"/></g>`; }
    if (v.canAdd) { const c = Math.min(1, Math.floor(n / max)), r = n - c * max, x = L.bat[0] + c * (bw + 5), y = foot - 6 - (r + 1) * (bh + 4); if (r < max) o += `<g class="ghost"><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="5"/><path d="M${x + bw / 2 - 6} ${y + bh / 2}h12M${x + bw / 2} ${y + bh / 2 - 6}v12"/></g>`; }
    g.innerHTML = o; g.querySelectorAll('.unit.new').forEach(e => e.onclick = () => onBatteries(-1)); g.querySelector('.ghost')?.addEventListener('click', () => onBatteries(1)); shown.units = n;
  }
  function paint() {
    const all = v.have + v.n; svg.querySelectorAll('.slot').forEach(e => { const i = +e.dataset.i; e.classList.toggle('on', i < all); e.classList.toggle('new', i >= v.have && i < all); e.style.transitionDelay = i >= v.have && all > shown.panels ? `${Math.min(300, (i - Math.max(v.have, shown.panels)) * 40)}ms` : '0ms'; }); shown.panels = all; stack();
    $('.sp b').textContent = v.isNew ? v.n : `+${v.n}`; $('.sb b').textContent = v.isNew ? v.m : `+${v.m}`; const B = [...box.querySelectorAll('.step button')]; [v.n <= v.minN, v.n >= v.maxAdd, v.m <= v.minM, !v.canAdd].forEach((x, i) => { B[i].disabled = x; });
    svg.setAttribute('aria-label', `House with ${all} panels and ${+v.kwh.toFixed(1)} kWh of battery.`); tick();
  }
  function tick() {
    const h = v.day?.[hour]; $('#bhr').value = hour; $('#bhl').textContent = clock(hour); if (!sky) return; if (skyDay !== v.date) sky.day(skyDay = v.date); const T = sky.times(), when = sky.middle(hour); sky.set(when, { cloud: .18, forward: !!timer }); svg.classList.toggle('night', when < T.rise || when > T.set); if (!h) return;
    const lost = h.pv > .05 ? h.waste / h.pv : 0, all = v.have + v.n, idle = Math.round(all * lost); svg.style.setProperty('--shine', `${Math.round(Math.min(1, h.pv / (v.kwp * .55)) * 60)}%`); svg.querySelectorAll('.slot').forEach(e => e.classList.toggle('idle', +e.dataset.i >= all - idle && +e.dataset.i < all));
    const units = svg.querySelectorAll('.unit'), each = 1 / Math.max(1, units.length); units.forEach((e, i) => { const f = Math.max(0, Math.min(1, (h.soc - i * each) / each)), b = e.querySelector('.fillbar'); b.style.transform = `scaleX(${f.toFixed(3)})`; });
    const lazy = v.unusedShare > .12 ? Math.floor(units.length * v.unusedShare) : 0; units.forEach((e, i) => e.classList.toggle('lazy', i >= units.length - lazy));
    const next = v.day[(hour + 23) % 24], into = (h.soc - next.soc) * v.kwh, run = (id, on, q, back) => { const r = $(id); r.getAnimations().forEach(a => a.cancel()); r.style.opacity = on ? 1 : 0; r.style.strokeWidth = 5; if (on && !matchMedia('(prefers-reduced-motion: reduce)').matches) r.animate([{ strokeDashoffset: back ? 0 : 17 }, { strokeDashoffset: back ? 17 : 0 }], { duration: Math.max(260, 1300 / (.5 + q)), iterations: Infinity }); };
    run('#bgrid', h.buy > .08, h.buy, false); run('#bbat', Math.abs(into) > .08, Math.abs(into), into > 0);
    $('#bsay').innerHTML = `<b>${clock(hour)}, average day.</b> ${h.pv > .05 ? `Panels could make ${kw(h.pv)}` : 'No sun'}, battery ${Math.round(h.soc * 100)}% full. ${h.waste > .15 ? `<span class="tag bad">${kw(h.waste)} of sun wasted</span>` : h.buy > .25 ? `<span class="tag">Buying ${kw(h.buy)} from the grid</span>` : '<span class="tag good">Running on your own power</span>'}`;
  }
  stop();
  return {
    /** have/haveKwh: owned already. n/m: added. day: 24 hourly means. */
    show(x) { const fresh = !v || v.isNew !== x.isNew || v.have !== x.have || v.maxAdd !== x.maxAdd; v = { ...v, ...x }; if (fresh || !L) draw(); paint(); },
    day(day, unusedShare) { v.day = day; v.unusedShare = unusedShare; tick(); }, 
    /** Lights up one part of the picture: 'panels', 'batteries' or null. */
    point(part) { svg.classList.toggle('point-p', part === 'panels'); svg.classList.toggle('point-b', part === 'batteries'); }, chip(cls, text) { const c = $('#chip'); c.className = `chip v${cls}`; c.innerHTML = text; },
    resize() { if (!v) return; draw(); paint(); }, theme() { sky?.redraw(); }, destroy() { clearInterval(timer); sky?.destroy(); },
  };
}
export const panelsOwned = kwp => Math.round(kwp / PANEL);

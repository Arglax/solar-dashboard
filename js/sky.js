// The sky behind the pictures: sun, moon with its real phase, stars, clouds and hills. Time can be dragged.
import { sunTimes, moonPhase } from './engine/sun.js';
import { showTip, hideTip } from './charts.js';
const still = matchMedia('(prefers-reduced-motion: reduce)'); let serial = 0;
// Height of the sun, then sky top, sky near the hills, ground, hills.
const SKY = {
  light: [[-.3, '#0b1230', '#1c2750', '#151c33', '#121a35'], [-.12, '#252b58', '#6f5079', '#23263f', '#2b2a4c'], [0, '#8d92c6', '#ffb68a', '#f5e5da', '#b49aa8'], [.12, '#bcd3f0', '#ffe2bf', '#fbf4ec', '#c4cbd0'], [.4, '#a9d5fa', '#e8f5ff', '#ffffff', '#c9dccf']],
  dark: [[-.3, '#060a19', '#121a30', '#11161f', '#0d1322'], [-.12, '#141938', '#372b4d', '#171b26', '#191a30'], [0, '#272a4c', '#774a33', '#1c2027', '#2d2935'], [.12, '#28405f', '#5b4a40', '#1b2128', '#29323b'], [.4, '#1f4a73', '#22384c', '#1b2128', '#243a3b']],
};
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, f) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join()})`; }, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function palette(h) { const P = SKY[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'], x = clamp(h, -.3, .4), i = Math.max(1, P.findIndex(p => p[0] >= x)), a = P[i - 1], b = P[i], f = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3, 4].map(k => mix(a[k], b[k], f)); }
function moonShape(phase, r) { const waning = phase > .5, p = waning ? 1 - phase : phase, c = Math.cos(2 * Math.PI * p); return { flip: waning ? -1 : 1, d: `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${Math.abs(c * r).toFixed(2)} ${r} 0 0 ${c > 0 ? 0 : 1} 0 ${-r}Z` }; }
const timeText = h => { const m = Math.round(h * 60), H = Math.floor(m / 60) % 24; return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };

/** L: { W, H, top, hills, r }. top and hills are the highest and lowest y of the sun's path. onDrag(hour) gets whole hours. */
export function createSky(svg, L, { onDrag } = {}) {
  const id = `sky${++serial}`, { W, H, r } = L, small = W < 500, mid = W / 2, reach = W * .43, g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'sky');
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, stars = Array.from({ length: small ? 26 : 52 }, () => `<circle class="star" cx="${(rnd() * W).toFixed(1)}" cy="${(rnd() * L.hills * .92).toFixed(1)}" r="${(.6 + rnd() * 1.1).toFixed(2)}" style="animation-delay:-${(rnd() * 5).toFixed(1)}s"/>`).join('');
  const hills = (y, a, n) => { let d = `M0 ${H}V${y}`; for (let i = 0; i < n; i++) { const w = W / n; d += `q${w / 2} ${-a * (.6 + rnd() * .8)} ${w} 0`; } return d + `V${H}Z`; }, puff = s => `<g transform="scale(${s})"><path d="M-38 12a13 13 0 0 1 3-25 20 20 0 0 1 37-6 15 15 0 0 1 25 9 11.5 11.5 0 0 1 0 22z"/></g>`;
  g.innerHTML = `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="${(L.hills / H).toFixed(3)}"/><stop offset="${Math.min(1, L.hills / H + .2).toFixed(3)}"/></linearGradient>
    <radialGradient id="${id}g"><stop offset="0" stop-color="#ffd257" stop-opacity=".75"/><stop offset=".45" stop-color="#ffc13d" stop-opacity=".22"/><stop offset="1" stop-color="#ffc13d" stop-opacity="0"/></radialGradient><radialGradient id="${id}s" cx=".4" cy=".35"><stop offset="0" stop-color="#fff3b8"/><stop offset=".6" stop-color="#ffcf3f"/><stop offset="1" stop-color="#f3a712"/></radialGradient>
    <radialGradient id="${id}m"><stop offset="0" stop-color="#dfe7ff" stop-opacity=".45"/><stop offset="1" stop-color="#dfe7ff" stop-opacity="0"/></radialGradient><clipPath id="${id}c"><path/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#${id}a)"/><g class="stars">${stars}</g>
    <g class="orb sun"><circle r="${r * 3.4}" fill="url(#${id}g)"/><g class="rays">${Array.from({ length: 12 }, (_, i) => `<path d="M0 ${-r * 1.28}V${-r * (i % 2 ? 1.52 : 1.72)}" transform="rotate(${i * 30})"/>`).join('')}</g><circle class="face" r="${r}" fill="url(#${id}s)"/><circle class="hit" r="${Math.max(24, r * 1.7)}"/></g>
    <g class="orb moon"><circle r="${r * 2.8}" fill="url(#${id}m)"/><circle r="${r * .92}" fill="#39425f"/><g class="lit"><path class="shape" fill="#f4f1e4"/><g clip-path="url(#${id}c)" fill="#d3cfbd">${[[-.35, -.3, .2], [.3, -.42, .13], [.12, .12, .24], [-.3, .4, .15], [.48, .34, .12], [-.62, .06, .1]].map(([x, y, q]) => `<circle cx="${x * r}" cy="${y * r}" r="${q * r}"/>`).join('')}</g></g><circle class="hit" r="${Math.max(24, r * 1.7)}"/></g>
    <g class="clouds">${[[.16, .42, 1, 46], [.7, .3, .82, 60], [.42, .62, 1.12, 74], [.9, .66, .74, 52]].map(([x, y, s, t]) => `<g transform="translate(${x * W} ${L.top + (L.hills - L.top) * y})"><g class="cloud" style="animation-duration:${t}s">${puff(s * (small ? .62 : 1))}</g></g>`).join('')}</g>
    <path class="hill far" d="${hills(L.hills + 6, small ? 18 : 28, small ? 3 : 5)}"/>`;
  svg.prepend(g); const $ = q => g.querySelector(q), stops = g.querySelectorAll(`#${id}a stop`), sun = $('.sun'), moon = $('.moon'), far = $('.hill.far'); let now = null, frame = 0, opt = { cloud: 0 }, T, M;
  far.style.fill = `url(#${id}h)`; $('defs').insertAdjacentHTML('beforeend', `<linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="0" y1="${L.hills - 40}" x2="0" y2="${Math.min(H, L.hills + H * .2)}"><stop offset="0"/><stop offset="1"/></linearGradient>`); const hs = g.querySelectorAll(`#${id}h stop`);
  const place = t => `translate(${(mid - reach + 2 * reach * t).toFixed(1)} ${(L.hills + r * .55 - Math.sin(Math.PI * clamp(t)) ** .85 * (L.hills + r * .55 - L.top)).toFixed(1)})`;
  function draw(h) {
    now = h; const x = ((h % 24) + 24) % 24, day = T.set - T.rise, t = (x - T.rise) / day, night = 24 - day, u = (((x - T.set) % 24) + 24) % 24 / night, height = t > -.2 && t < 1.2 ? Math.sin(Math.PI * t) : -1, c = palette(height), dark = height < -.02;
    stops.forEach((s, i) => s.setAttribute('stop-color', c[i])); hs[0].setAttribute('stop-color', c[3]); hs[1].setAttribute('stop-color', c[2]);
    sun.setAttribute('transform', place(clamp(t, -.02, 1.02))); sun.style.opacity = clamp((height + .06) / .1); sun.style.pointerEvents = dark ? 'none' : ''; moon.setAttribute('transform', place(clamp(u, 0, 1))); moon.style.opacity = u <= 1 ? clamp(Math.sin(Math.PI * u) / .14) : 0; moon.style.pointerEvents = dark ? '' : 'none';
    $('.stars').style.opacity = clamp(-height / .25) * (1 - opt.cloud * .7); const cl = $('.clouds'); cl.style.fill = dark ? '#3a4566' : height < .15 ? '#f3d3c0' : document.documentElement.dataset.theme === 'dark' ? '#8fa6bd' : '#ffffff'; [...cl.children].forEach((e, i) => { e.style.opacity = clamp(opt.cloud * 4.6 - i) * (dark ? .55 : .92); }); $('.sun .rays').style.opacity = 1 - opt.cloud * .8;
    svg.parentElement?.classList.toggle('after-dark', dark); return { dark, height };
  }
  function day(date) { T = sunTimes(date); M = moonPhase(date); const s = moonShape(M.phase, r * .92); $('.moon .lit').setAttribute('transform', `scale(${s.flip} 1)`); $('.moon .shape').setAttribute('d', s.d); $(`#${id}c path`).setAttribute('d', s.d); }
  function set(h, o = {}) {
    opt = { ...opt, ...o };
    cancelAnimationFrame(frame); if (now == null || still.matches || o.jump) return draw(h);
    let from = ((now % 24) + 24) % 24, d = h - from; if (o.forward ? d < 0 : d < -12) d += 24; else if (!o.forward && d > 12) d -= 24; const ms = o.forward ? 860 : 420, t0 = performance.now(), step = t => { const f = clamp((t - t0) / ms), e = o.forward ? f : 1 - (1 - f) ** 3; draw(from + d * e); if (f < 1 && g.isConnected) frame = requestAnimationFrame(step); }; frame = requestAnimationFrame(step);
  }
  day('2026-01-01');
  for (const [el, isSun] of [[sun, true], [moon, false]]) {
    let start = null, moved = false; el.onpointerdown = e => { start = { x: e.clientX, h: now }; moved = false; el.setPointerCapture(e.pointerId); e.preventDefault(); };
    el.onpointermove = e => { if (!start) return; const k = W / svg.getBoundingClientRect().width, dx = (e.clientX - start.x) * k; if (Math.abs(dx) > 5) moved = true; if (moved) { hideTip(); const span = isSun ? T.set - T.rise : 24 - (T.set - T.rise), h = (((start.h + dx / (2 * reach) * span) % 24) + 24) % 24; onDrag?.(Math.floor(h)); } };
    el.onpointerup = el.onpointercancel = e => { if (start && !moved && e.type === 'pointerup') { showTip(isSun ? `<b>Sun</b>Rises about ${timeText(T.rise)}<br>Sets about ${timeText(T.set)}` : `<b>${M.name}</b>About ${Math.round(M.lit * 100)}% lit`, e.clientX, e.clientY); setTimeout(hideTip, 2600); } start = null; };
  }
  // An hour is drawn at its middle, but the hours of sunrise and sunset are drawn while the sun is still in view.
  const middle = h => h < T.rise && h + 1 > T.rise ? Math.min(h + .95, T.rise + .5) : h < T.set && h + 1 > T.set ? Math.max(h + .02, T.set - .5) : h + .5;
  return { set, day, middle, redraw: () => now != null && draw(now), times: () => T, destroy: () => { cancelAnimationFrame(frame); g.remove(); } };
}
/** How cloudy each hour was, 0 to 1: the hour's sun against the best the same hour did within two weeks. */
export function cloudiness(potential, date, hour) {
  if (!potential) return 0; const at = (d, h) => potential.get(`${d} ${String(h).padStart(2, '0')}:00`), days = Array.from({ length: 29 }, (_, i) => new Date(Date.parse(date + 'T00:00Z') + (i - 14) * 864e5).toISOString().slice(0, 10));
  const one = h => { const v = at(date, h), best = Math.max(0, ...days.map(d => at(d, h) ?? 0)); return v == null || best < .05 ? null : clamp(1 - v / best); };
  const mine = hour >= 7 && hour <= 16 ? one(hour) : null; if (mine != null) return mine; const all = [8, 10, 12, 14, 16].map(one).filter(v => v != null); return all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0;
}

import { state } from '../store.js';
import { forecast } from '../forecast.js';
import { ART } from '../scene.js';
import { createSky, cloudiness } from '../sky.js';
import { stacked, legend, esc } from '../charts.js';
import { day, findings, flows, supply } from '../engine/insights.js';
import { batNet, hourOf } from '../engine/model.js';
import { tt } from '../help.js';
import { kwh, kw, peso, pct, clock, longDate, shortDate, range, time12 } from '../format.js';

const PARTS = [{ k: 'sun', n: 'Straight from sun', c: '--sun' }, { k: 'bat', n: 'Battery', c: '--bat' }, { k: 'grid', n: 'Grid', c: '--grid' }];
const hidden = new Set(); let timer = null, node = 'home', hour = null, liveMode = false;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const COL = { solar: '--sun', home: '--home', battery: '--bat', grid: '--grid' }, NAME = { solar: 'Solar panels', home: 'Your home', battery: 'Battery', grid: 'Grid' };

// Each part has a drawing spot [x, y], a text spot and a scale.
const layout = small => small
  ? { W: 380, H: 540, k: .82, sky: { top: 34, hills: 150, r: 17 }, solar: [190, 174], home: [190, 338], battery: [66, 464], grid: [314, 464], txt: { solar: [264, 146, 'start'], home: [264, 322, 'start'], battery: [66, 512, 'middle'], grid: [314, 512, 'middle'] } }
  : { W: 780, H: 528, k: 1.12, sky: { top: 44, hills: 196, r: 24 }, solar: [390, 206], home: [390, 416], battery: [118, 416], grid: [662, 416], txt: { solar: [474, 170, 'start'], home: [390, 496, 'middle'], battery: [118, 496, 'middle'], grid: [662, 496, 'middle'] } };
function wires(L) {
  const { solar: s, home: h, battery: b, grid: g } = L, m = L.W < 500, y = s[1] + 4;
  const down = (x, dir) => `M${s[0] + dir * (m ? 40 : 62)} ${y} L${x - dir * 26} ${y} Q${x} ${y} ${x} ${y + 26} L${x} ${b[1] - (m ? 74 : 104)}`;
  return { solarHome: `M${s[0]} ${s[1] + (m ? 38 : 50)} L${h[0]} ${h[1] - (m ? 56 : 78)}`, solarBat: down(b[0], -1), solarGrid: down(g[0], 1),
    batHome: m ? `M${b[0] + 34} ${b[1] - 14} L${h[0] - 26} ${b[1] - 14} Q${h[0] - 8} ${b[1] - 14} ${h[0] - 8} ${b[1] - 34} L${h[0] - 8} ${h[1] + 40}` : `M${b[0] + 50} ${b[1]} L${h[0] - 62} ${h[1]}`,
    gridHome: m ? `M${g[0] - 34} ${g[1] - 14} L${h[0] + 26} ${g[1] - 14} Q${h[0] + 8} ${g[1] - 14} ${h[0] + 8} ${g[1] - 34} L${h[0] + 8} ${h[1] + 40}` : `M${g[0] - 50} ${g[1]} L${h[0] + 62} ${h[1]}` };
}
const WC = { solarHome: '--sun', solarBat: '--sun', solarGrid: '--sun', batHome: '--bat', gridHome: '--grid' };
const USES = { solar: ['solarHome', 'solarBat', 'solarGrid'], home: ['solarHome', 'batHome', 'gridHome'], battery: ['solarBat', 'batHome'], grid: ['gridHome', 'solarGrid'] };

export function render(root, arg) {
  stop(); const ds = state.days; liveMode = !arg && !!state.live?.ok; const last = ds.findLast(d => d.n === 24)?.d ?? ds.at(-1).d, d = state.byDay.has(arg) ? arg : last;
  const x = day(state, d), i = ds.findIndex(o => o.d === d); hour ??= 12; let small = innerWidth < 700, L = layout(small), sky = null, skyDate = null;
  root.innerHTML = `<div class="head"><h1 id="ttl"></h1><p id="sub"></p></div>
  <div class="c live w8 stretch"><div class="stage"><svg class="flow" id="flow" role="group" aria-label="Power flow. Choose a part to see details."></svg></div>
   <div class="scrub" id="scrub"><button class="icon" id="play" aria-label="Play the day"></button><input type="range" id="hr" min="0" max="23" step="1" aria-label="Hour of the day"><output id="hl"></output></div></div>
  <div class="c w4 stretch detail" id="detail" aria-live="polite"></div>
  <div class="c w12"><div class="bar-row"><h2>${tt('Hour by hour')}</h2><div class="daynav"><button class="icon" id="prev" ${i <= 0 ? 'disabled' : ''} aria-label="Previous day">‹</button><input type="date" id="pick" class="icon" value="${d}" min="${ds[0].d}" max="${ds.at(-1).d}" aria-label="Choose a day"><button class="icon" id="next" ${i >= ds.length - 1 ? 'disabled' : ''} aria-label="Next day">›</button></div></div>
   <p class="m">Height is how much your home used, in kWh. Color is who supplied it. Choose an hour to see its power flow.</p><div class="key" id="key"></div><svg class="ch" id="bars"></svg></div>
  <div class="c w4 half stat stretch"><small>${tt('Saved this day')}</small><strong>${peso(x.saved)}</strong><small>${kwh(x.own)} you did not buy</small></div>
  <div class="c w4 half stat stretch"><small>${tt('Paid to the grid')}</small><strong>${peso(x.paid)}</strong><small>${kwh(x.buy)} bought</small></div>
  <div class="c w4 stat stretch"><small>${tt('Income you could not collect yet')}</small><strong>${x.held ? range(x.held[0] * state.settings.credit, x.held[1] * state.settings.credit, peso) : 'Not known yet'}</strong><small>Sun held back, if sold at ₱${state.settings.credit} per kWh</small></div>
  <div class="c w7 stretch"><h2>${tt('What happened')}</h2><ul class="rows">${findings(state, x).map(([t, a, b]) => `<li><b>${esc(a)}</b><small>${esc(b)}</small></li>`).join('')}</ul></div>
  <div class="c w5 stretch" id="fc"><h2>${tt('Next 7 days')}</h2><p class="m">Loading the weather forecast.</p></div>`;
  const $ = q => root.querySelector(q), bars = $('#bars');
  $('#ttl').textContent = `Your home ran ${pct(x.share)} on its own power`;
  $('#sub').textContent = `${longDate(d)}. You used ${kwh(x.load)} and bought ${kwh(x.buy)} from the grid.`;

  const svg = $('#flow');
  const build = () => { sky?.destroy(); skyDate = null; small = innerWidth < 700; L = layout(small); const W = wires(L); svg.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`);
    svg.innerHTML = Object.entries(W).map(([k, p]) => `<path class="wire" data-w="${k}" d="${p}"/><path class="run" data-r="${k}" d="${p}" stroke="var(${WC[k]})"/>`).join('')
      + ['solar', 'battery', 'grid', 'home'].map(k => { const [a, b] = L[k], [tx, ty, an] = L.txt[k], z = L.k;
        return `<g class="node" data-n="${k}" tabindex="0" role="button" style="--nc:var(${COL[k]})"><ellipse class="halo" cx="${a}" cy="${b - 16 * z}" rx="${76 * z}" ry="${66 * z}"/><g transform="translate(${a} ${b}) scale(${z})"><g class="art">${ART[k]()}</g></g><text class="w" x="${tx}" y="${ty}" style="text-anchor:${an}"></text><text class="n" x="${tx}" y="${ty + 20}" style="text-anchor:${an}">${NAME[k]}</text></g>`; }).join('');
    svg.querySelectorAll('.node').forEach(g => { const k = g.dataset.n; g.onclick = () => { node = k; paint(); }; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); node = k; paint(); } };
      const dim = on => svg.querySelectorAll('[data-w],[data-r]').forEach(w => w.classList.toggle('faded', on && !USES[k].includes(w.dataset.w ?? w.dataset.r))); g.onpointerenter = () => dim(true); g.onpointerleave = () => dim(false); });
    sky = createSky(svg, { W: L.W, H: L.H, ...L.sky }, { onDrag: h => { if (h === hour && !liveMode) return; liveMode = false; play(false); hour = h; paint(); } }); };
  const reading = () => {
    if (liveMode) { const v = state.live; return { h: { pv: v.pv / 1000, load: v.load / 1000, buy: Math.max(0, v.grid) / 1000, sell: Math.max(0, -v.grid) / 1000 }, soc: v.soc / 100, est: false, when: v.shared ? time12(v.at) : 'Now', hr: new Date().getHours() }; }
    const j = Math.max(0, x.hs.findIndex(h => hourOf(h.t) === hour)); return { h: x.hs[j], soc: x.lv[j].soc, est: x.lv[j].est, when: clock(hourOf(x.hs[j].t)), hr: hourOf(x.hs[j].t) }; };
  function paint() {
    const v = reading(), f = flows(v.h), n = batNet(v.h);
    const val = { solar: kw(v.h.pv), home: kw(v.h.load), battery: v.soc == null ? kw(Math.abs(n)) : pct(v.soc), grid: kw(v.h.buy || v.h.sell) };
    for (const [k, q] of Object.entries(f)) { const r = svg.querySelector(`[data-r="${k}"]`), on = q >= 0.03; r.style.opacity = on ? 1 : 0; r.getAnimations().forEach(a => a.cancel()); if (on && !still.matches) r.animate([{ strokeDashoffset: 17 }, { strokeDashoffset: 0 }], { duration: Math.max(260, 1300 / (0.5 + q)), iterations: Infinity }); r.style.strokeWidth = 5 + Math.min(4, q); }
    svg.querySelectorAll('.node').forEach(g => { const k = g.dataset.n; g.classList.toggle('sel', k === node); g.querySelector('.w').textContent = val[k]; g.setAttribute('aria-label', `${NAME[k]}, ${val[k]}`); g.setAttribute('aria-pressed', k === node); });
    svg.querySelectorAll('.lvl').forEach(e => e.classList.toggle('on', (v.soc ?? 0) * 6 > +e.dataset.l + .35)); const on = liveMode ? new Date().toLocaleDateString('en-CA') : d; if (on !== skyDate) sky.day(skyDate = on); const T = sky.times(), when = liveMode ? new Date().getHours() + new Date().getMinutes() / 60 : sky.middle(v.hr);
    sky.set(when, { cloud: cloudiness(state.potential, on, v.hr), forward: !!timer }); svg.querySelector('[data-n=home]').classList.toggle('night', when < T.rise || when > T.set); svg.style.setProperty('--shine', `${Math.round(Math.min(1, v.h.pv / (state.settings.kwp * .7)) * 55)}%`);
    const during = liveMode ? `on ${shortDate(d)}` : 'this day', bad = v.est ? ' <small>estimated</small>' : '';
    const D = { solar: ['Solar panels', kw(v.h.pv), [[`Made ${during}`, kwh(x.pv)], ['To your home', kw(f.solarHome)], ['To the battery', kw(f.solarBat)]], v.h.pv < 0.05 ? 'No sun right now, so the panels are resting.' : (v.soc ?? 0) >= 0.93 && v.h.pv < v.h.load + 0.3 ? 'The battery is full and you cannot sell yet, so the panels only make what your home uses.' : f.solarBat > f.solarHome ? 'Most of the sun is going into the battery for tonight.' : 'Most of the sun is going straight to your home.'],
      home: ['Your home', kw(v.h.load), [[`Used ${during}`, kwh(x.load)], ['Average', kwh(x.load / Math.max(1, x.n)) + ' an hour'], ['On your own power', pct(x.share)]], v.h.load > 1.8 * x.load / Math.max(1, x.n) ? 'This is a heavy hour. Aircon, pumps, ovens and heaters are the usual reasons.' : 'This is a normal hour for your home.'],
      battery: ['Battery', v.soc == null ? '--' : pct(v.soc) + bad, [[n > 0.03 ? 'Charging at' : 'Supplying', kw(Math.abs(n))], [`Put in ${during}`, kwh(x.charge)], [`Taken out ${during}`, kwh(x.discharge)]], v.soc == null ? 'The level is known after the first night it empties.' : v.soc <= state.settings.minSoc + 0.01 ? `It stops at ${pct(state.settings.minSoc)} to protect itself. The grid covers the rest.` : n > 0.03 ? 'Storing extra sun for tonight.' : `About ${kwh((v.soc - state.settings.minSoc) * state.settings.kwh)} left to use.`],
      grid: ['Grid', kw(v.h.buy || v.h.sell), [[`Bought ${during}`, kwh(x.buy)], ['Cost', peso(x.paid)], ['Sent out, unpaid', kwh(x.sell)]], v.h.buy > 0.2 ? 'You are buying from the grid now.' : v.h.buy > 0.02 ? 'A small trickle. The inverter keeps a little grid power flowing even when the battery has charge.' : 'You are not buying anything.'] }[node];
    const el = $('#detail'); el.style.setProperty('--nc', `var(${COL[node]})`);
    el.innerHTML = `<small>${esc(liveMode ? (state.live.shared ? `Sent from home at ${time12(state.live.at)}` : 'Live now') : `${v.when} to ${clock(v.hr + 1)}`)}</small><h2><span class="dot"></span>${tt(D[0])}</h2><div class="stat"><strong>${D[1]}</strong></div><p style="margin:8px 0 12px">${esc(D[3])}</p>${D[2].map(([a, b]) => `<div class="f"><span>${a}</span><b>${b}</b></div>`).join('')}`;
    $('#hr').value = v.hr; $('#hl').textContent = v.when; bars.querySelectorAll('.hit').forEach(e => e.classList.toggle('sel', !liveMode && +e.dataset.i === x.hs.findIndex(h => hourOf(h.t) === hour)));
    const hi = { solar: 'sun', battery: 'bat', grid: 'grid' }[node]; bars.querySelectorAll('[data-s]').forEach(e => e.classList.toggle('dim', !!hi && e.dataset.s !== hi));
  }
  const rows = x.hs.map(supply), draw = () => { stacked(bars, { rows, parts: PARTS, hidden, height: small ? 230 : 260, label: j => clock(hourOf(x.hs[j].t)), every: small ? 6 : 3, selected: null, onPick: j => { liveMode = false; hour = hourOf(x.hs[j].t); paint(); if (small) svg.scrollIntoView({ behavior: 'smooth', block: 'center' }); },
    tip: j => `<b>${clock(hourOf(x.hs[j].t))}: ${kwh(x.hs[j].load)}</b>Sun ${kwh(rows[j].sun)}<br>Battery ${kwh(rows[j].bat)}<br>Grid ${kwh(rows[j].grid)}` }); paint(); };
  const play = on => { stop(); $('#play').innerHTML = on ? '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M5 3h4v14H5zM11 3h4v14h-4z"/></svg>' : '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M5 3l12 7-12 7z"/></svg>'; $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play the day'); if (on) timer = setInterval(() => { if (!root.isConnected || !document.contains(svg)) return stop(); hour = (hour + 1) % 24; paint(); }, 900); };
  const FP = [{ k: 'solar', n: 'Solar you could make', c: '--sun' }]; let days7 = null;
  const drawFc = () => { const el = $('#fc'); if (!days7) { el.innerHTML = `<h2>${tt('Next 7 days')}</h2><p class="m">${state.source === 'sample' ? 'Add your own readings to see a forecast.' : 'The forecast could not be loaded. It needs the internet and at least 7 full days of readings.'}</p>`; return; }
    const best = [...days7].sort((a, b) => b.solar - a.solar)[0], sum = days7.reduce((a, d) => a + d.buy, 0), nm = d => new Date(d + 'T12:00').toLocaleDateString('en', { weekday: 'short' });
    el.innerHTML = `<h2>${tt('Next 7 days')}</h2><p class="m">Solar you could make each day, in kWh. ${nm(best.d)} looks sunniest, so plan laundry and other heavy loads then. Expect to buy about ${kwh(sum, 0)} in all.</p><svg class="ch" id="fcs" style="margin-top:8px"></svg><small>Weather: Open-Meteo, Metro Manila.</small>`;
    stacked($('#fcs'), { rows: days7, parts: FP, height: 200, label: i => nm(days7[i].d), top: i => days7[i].solar.toFixed(0), tip: i => `<b>${longDate(days7[i].d)}</b>Solar ${kwh(days7[i].solar)}<br>Likely use ${kwh(days7[i].load)}<br>Likely bought ${kwh(days7[i].buy)}` }); };
  forecast().catch(() => null).then(f => { days7 = f; if (root.isConnected) drawFc(); });
  build(); legend($('#key'), bars, PARTS, hidden, draw); draw(); play(false);
  $('#play').onclick = () => { liveMode = false; play(!timer); }; $('#hr').oninput = e => { liveMode = false; play(false); hour = +e.target.value; paint(); };
  const go = n => { if (ds[n]) location.hash = `#/live/${ds[n].d}`; }; $('#prev').onclick = () => go(i - 1); $('#next').onclick = () => go(i + 1); $('#pick').onchange = e => { if (state.byDay.has(e.target.value)) location.hash = `#/live/${e.target.value}`; };
  return { resize: () => { build(); draw(); if (days7) drawFc(); }, live: () => { if (liveMode) paint(); }, theme: () => sky?.redraw(), destroy: stop };
}
function stop() { clearInterval(timer); timer = null; }

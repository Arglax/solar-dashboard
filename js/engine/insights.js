// Plain-language findings. Every sentence comes from a number in the data.
import { monthlyBill, hourOf, batNet } from './model.js';
import { clock, kwh, peso, pct, range } from '../format.js';

export const rate = s => s.rateScale * monthlyBill(200) / 200;
export function flows(h) {
  const n = batNet(h), charge = Math.max(0, n), out = Math.max(0, -n), direct = Math.max(0, h.pv - charge - h.sell);
  return { solarHome: Math.min(direct, h.load), solarBat: Math.min(charge, Math.max(0, h.pv)), solarGrid: Math.min(h.sell, h.pv), batHome: Math.min(out, h.load), gridHome: h.buy };
}
export function supply(h) {              // splits the home's use so the parts always add up to the use
  const grid = Math.min(h.buy, h.load), bat = Math.min(Math.max(0, -batNet(h)), h.load - grid);
  return { sun: Math.max(0, h.load - grid - bat), bat, grid };
}
export function day(state, d) {
  const o = state.byDay.get(d); if (!o) return null;
  const s = state.settings, r = rate(s), hs = o.idx.map(i => state.hours[i]), lv = o.idx.map(i => state.levels[i]);
  const own = Math.max(0, o.load - o.buy), known = o.idx.every(i => state.held?.[i]), held = known ? o.idx.reduce((a, i) => [a[0] + state.held[i][0], a[1] + state.held[i][1]], [0, 0]) : null;
  const full = hs.findIndex((h, i) => (lv[i].soc ?? 0) >= 0.93), empty = hs.findIndex((h, i) => lv[i].empty && hourOf(h.t) >= 17), dawn = hs.some((h, i) => lv[i].empty && hourOf(h.t) < 7);
  const parts = hs.reduce((a, h) => { const x = supply(h); a.sun += x.sun; a.bat += x.bat; a.grid += x.grid; return a; }, { sun: 0, bat: 0, grid: 0 });
  return { ...o, hs, lv, own, share: o.load ? own / o.load : 0, saved: own * r, paid: o.buy * r, held, parts, full: full < 0 ? null : hourOf(hs[full].t), empty: empty < 0 ? null : hourOf(hs[empty].t), dawn };
}
export function findings(state, x) {
  const out = [], s = state.settings;
  if (x.n < 24) out.push(['info', 'This day is not complete', `${x.n} of 24 hours are recorded, so totals are too low.`]);
  if (x.full != null) out.push(['warn', `Battery was full by about ${clock(x.full + 1)}`, !x.held ? 'How much sun was held back is not known yet, because the weather record for this day is not in.' : x.held[1] > 0.5 ? `About ${range(x.held[0], x.held[1], v => kwh(v, 0))} of sun had nowhere to go after that. Sold at ₱${s.credit}, that is ${range(x.held[0] * s.credit, x.held[1] * s.credit, peso)}.` : 'Your home and battery used nearly all of the sun.']);
  else out.push(['info', 'The battery never filled up', 'Every bit of sun was used or stored. More panels would have helped this day.']);
  let best = 0, at = 0; for (let i = 0; i + 2 < x.hs.length; i++) { const v = x.hs[i].load + x.hs[i + 1].load + x.hs[i + 2].load; if (v > best) { best = v; at = hourOf(x.hs[i].t); } }
  out.push(['info', `Biggest use was ${clock(at)} to ${clock(at + 3)}`, `${kwh(best)}, or ${pct(best / x.load)} of the day.${(at >= 17 || at < 6) && x.full != null ? ' Running one heavy appliance at noon instead would use sun you lost.' : ''}`]);
  if (x.empty != null) out.push(['warn', `Battery ran out near ${clock(x.empty)}`, 'The grid took over until sunrise.']);
  else if (x.dawn) out.push(['warn', 'Battery was empty before sunrise', 'The night before used it up, so the grid covered the early hours.']);
  else if (x.n === 24) out.push(['good', 'The battery lasted the whole day', 'You needed the grid only for small amounts.']);
  return out;
}
export function months(state) {
  const m = new Map();
  for (const d of state.days) { const k = d.d.slice(0, 7), o = m.get(k) ?? { m: k, days: 0, pv: 0, load: 0, buy: 0, sell: 0, held: [0, 0] }; o.days += d.n / 24; for (const f of ['pv', 'load', 'buy', 'sell']) o[f] += d[f];
    for (const i of d.idx) { const x = state.held?.[i]; if (x) { o.held[0] += x[0]; o.held[1] += x[1]; } } m.set(k, o); }
  return [...m.values()].map(o => { const [y, mo] = o.m.split('-').map(Number), full = new Date(y, mo, 0).getDate(); o.partial = o.days < full - 1.5; o.own = o.load - o.buy; o.bill = monthlyBill(o.buy) * state.settings.rateScale; o.without = monthlyBill(o.load) * state.settings.rateScale; return o; });
}
export function totals(state) {
  const t = { pv: 0, load: 0, buy: 0, sell: 0, charge: 0, discharge: 0, days: 0, held: [0, 0] };
  for (const d of state.days) { for (const f of ['pv', 'load', 'buy', 'sell', 'charge', 'discharge']) t[f] += d[f]; t.days += d.n / 24; }
  for (const x of state.held ?? []) if (x) { t.held[0] += x[0]; t.held[1] += x[1]; }
  t.share = 1 - t.buy / t.load; t.first = state.days[0]?.d; t.last = state.days.at(-1)?.d; return t;
}
// Morning output against the sun model, first weeks against latest weeks. The model does not know the roof's tilt,
// so the season still shows in this number. It must not be read as dirt or wear on its own.
export function panelTrend(state) {
  const pts = [];
  state.hours.forEach((h, i) => { const x = hourOf(h.t), q = state.potential?.get(h.t.slice(0, 13) + ':00'), before = i ? state.levels[i - 1].soc : null; if (x < 8 || x > 10 || !q || before == null || before > 0.6) return; pts.push([h.t.slice(0, 10), h.pv, q * state.settings.kwp]); });
  const ds = [...new Set(pts.map(p => p[0]))]; if (ds.length < 60) return null;
  const f = set => { const a = pts.filter(p => set.has(p[0])); return a.reduce((x, p) => x + p[1], 0) / a.reduce((x, p) => x + p[2], 0); };
  return { early: f(new Set(ds.slice(0, 30))), late: f(new Set(ds.slice(-30))), days: ds.length };
}

// Two strings on the same roof should keep the same current ratio. A shift points to one string, whatever the season.
export function stringDrift(tech) {
  const r = (tech?.daily ?? []).map(d => d[7]).filter(Boolean); if (r.length < 40) return null;
  const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], a = med(r.slice(0, 20)), b = med(r.slice(-20)); return { early: a, late: b, change: b / a - 1 };
}
// Same calendar weeks one year apart: the only fair test for slow loss from dirt or age.
export function yearChange(state) {
  const f = (from, to) => { let m = 0, q = 0, n = 0; state.hours.forEach((h, i) => { const d = h.t.slice(0, 10), x = hourOf(h.t), p = state.potential?.get(h.t.slice(0, 13) + ':00'), b = i ? state.levels[i - 1].soc : null; if (d < from || d > to || x < 8 || x > 10 || !p || b == null || b > 0.6) return; m += h.pv; q += p * state.settings.kwp; n++; }); return n > 40 ? m / q : null; };
  const last = state.days.at(-1)?.d; if (!last) return null; const back = n => new Date(Date.parse(last) - n * 864e5).toISOString().slice(0, 10), now = f(back(45), last), then = f(back(410), back(365)); return now && then ? now / then - 1 : null;
}

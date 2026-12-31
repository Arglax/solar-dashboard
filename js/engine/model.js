// Turns measured hours into: battery level, sun the panels could have made, and long-run bills.
import { simulate } from './simulate.js';
import { monthlyBill, billsWithCredit, MERALCO_2026_12 } from './tariff.js';

export const DEFAULTS = { kwp: 5, kwh: 10, minSoc: 0.2, roundTrip: 0.92, leak: 0.08, inverterKw: 5, pvLimitKw: 8, pvMaxKwp: 10,
  batteryKw: 5, inputVolts: 500, inputAmps: 20, credit: 5.5, rateScale: 1, tariffId: MERALCO_2026_12.id };
export const hourOf = t => +t.slice(11, 13);
export const dayOf = t => t.slice(0, 10);
const eta = s => Math.sqrt(s.roundTrip);
export const batNet = h => h.pv + h.buy - h.sell - h.load;           // + into the battery

export function batterySpec(s, kwh = s.kwh) {
  return { kwh, minSoc: s.minSoc, etaC: eta(s), etaD: eta(s), maxChargeKw: s.batteryKw, maxDischargeKw: s.batteryKw };
}

// Night hours where the house runs almost only on the grid: the battery is at its reserve.
const atFloor = h => { const x = hourOf(h.t); return (x >= 19 || x <= 6) && Math.abs(batNet(h)) < 0.12 && h.buy > 0.85 * h.load && h.load > 0.1; };

// Battery level at the END of each hour. Measured values win; the rest is counted from the last known reserve point.
export function batteryLevels(hours, s) {
  const usable = s.kwh * (1 - s.minSoc), k = eta(s);
  let e = null, prev = null;
  const out = hours.map(h => {
    if (prev && Date.parse(h.t.replace(' ', 'T') + 'Z') - Date.parse(prev.replace(' ', 'T') + 'Z') !== 36e5) e = null;
    prev = h.t;
    if (h.soc != null) { e = s.kwh * (h.soc / 100 - s.minSoc); return { soc: h.soc / 100, est: false, empty: h.soc / 100 <= s.minSoc + 0.005 }; }
    const empty = atFloor(h);
    if (empty) e = 0;
    else if (e != null) { const n = batNet(h); e = Math.min(usable, Math.max(0, e + (n > 0 ? n * k : n / k))); }
    return { soc: e == null ? null : s.minSoc + e / s.kwh, est: true, empty };
  });
  // The battery often runs out partway through an hour: a heavy grid share, then a full grid hour.
  for (let i = out.length - 2; i >= 0; i--) { const h = hours[i], x = hourOf(h.t); if (!out[i].empty && out[i].est && out[i + 1].empty && (x >= 17 || x <= 6) && h.buy > 0.25 && h.buy > 0.35 * h.load) Object.assign(out[i], { empty: true, soc: s.minSoc }); }
  return out;
}

/** potential: Map from "YYYY-MM-DD HH:00" to modelled kWh per kWp before calibration. */
export function calibrate(hours, levels, potential, s) {
  const m = new Float64Array(24), p = new Float64Array(24), n = new Int32Array(24);
  hours.forEach((h, i) => {
    const q = potential.get(h.t.slice(0, 13) + ':00'), before = i ? levels[i - 1].soc : null, x = hourOf(h.t);
    if (q == null || q * s.kwp < 0.05 || before == null || levels[i].soc == null) return;
    if (before > 0.72 || levels[i].soc > 0.93 || batNet(h) > s.batteryKw * 0.75) return;   // battery nearly full or at its limit: output may be held back
    m[x] += h.pv; p[x] += q * s.kwp; n[x]++;
  });
  const tot = (a, lo, hi) => a.slice(lo, hi).reduce((x, y) => x + y, 0);
  const days = Math.max(...n);
  if (days < 20 || !tot(p, 7, 12)) return { ok: false, days, low: flat(0.68), high: flat(0.74) };
  const base = tot(m, 7, 12) / tot(p, 7, 12);
  const low = Array.from({ length: 24 }, (_, x) => (n[x] >= 15 ? m[x] / p[x] : base * 0.7));
  // Afternoon hours with room in the battery are mostly cloudy hours, so they understate good afternoons.
  // The high case gives an afternoon hour the ratio of the matching morning hour.
  const high = low.map((r, x) => (x >= 12 && x <= 17 ? Math.max(r, low[23 - x]) : r));
  return { ok: true, days, base, low, high };
}
const flat = k => Array(24).fill(k);

// Only hours with a full battery count. In any other hour a gap between model and meter is weather, not lost sun.
export function heldBack(hours, levels, potential, cal, s) {
  return hours.map((h, i) => {
    const q = potential.get(h.t.slice(0, 13) + ':00');
    if (q == null) return null;
    if (levels[i].soc == null || levels[i].soc < 0.93) return [0, 0];
    const x = hourOf(h.t);
    return [Math.max(0, q * s.kwp * cal.low[x] - h.pv), Math.max(0, q * s.kwp * cal.high[x] - h.pv)];
  });
}

export function groupDays(hours, levels) {
  const out = new Map();
  hours.forEach((h, i) => {
    const d = dayOf(h.t);
    const o = out.get(d) ?? { d, pv: 0, load: 0, buy: 0, sell: 0, charge: 0, discharge: 0, n: 0, idx: [], emptyAt: null };
    o.pv += h.pv; o.load += h.load; o.buy += h.buy; o.sell += h.sell; o.n++; o.idx.push(i);
    const b = batNet(h); if (b > 0) o.charge += b; else o.discharge -= b;
    if (levels[i].empty && o.emptyAt == null) o.emptyAt = hourOf(h.t);
    out.set(d, o);
  });
  return [...out.values()];
}

// Nights are counted 6 PM to 7 AM so one bad night is not counted on two dates.
export function emptyNights(hours, levels) {
  const nights = new Map();
  hours.forEach((h, i) => {
    const x = hourOf(h.t);
    if (x > 6 && x < 18) return;
    const d = x >= 18 ? dayOf(h.t) : new Date(Date.parse(dayOf(h.t)) - 864e5).toISOString().slice(0, 10);
    const o = nights.get(d) ?? { n: 0, at: null };
    o.n++; if (levels[i].empty && o.at == null) o.at = x >= 18 ? x : x + 24;
    nights.set(d, o);
  });
  const full = [...nights.values()].filter(o => o.n >= 12), hit = full.filter(o => o.at != null).map(o => o.at).sort((a, b) => a - b);
  return { nights: full.length, empty: hit.length, typical: hit.length ? hit[hit.length >> 1] % 24 : null };
}

function rng(seed) { let s = seed; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; }
const HOT = { 3: 1.1, 4: 1.25, 5: 1.25 };

// One load value per weather hour, drawn from the home's own complete days in the same month.
// Months without data borrow from the closest month; the cautious case adds a hotter March to May.
export function longLoad(times, days, hours, { hot = false, scale = 1, shiftKwh = 0 } = {}) {
  const pool = {};
  for (const d of days) if (d.n === 24) (pool[+d.d.slice(5, 7)] ??= []).push(d.idx.map(i => hours[i].load));
  const have = Object.keys(pool).map(Number);
  if (!have.length) throw new Error('At least one complete day of data is needed.');
  const warm = [7, 6, 8, 5, 4].find(m => pool[m]);
  const pick = m => pool[m] ? m : (m >= 3 && m <= 5 && warm) ? warm : have.reduce((a, b) => { const g = x => Math.min(Math.abs(x - m), 12 - Math.abs(x - m)); return g(b) < g(a) ? b : a; });
  const r = rng(20261231), out = new Float64Array(times.length);
  let cur = '', day = null, f = 1;
  times.forEach((t, i) => {
    const d = dayOf(t);
    if (d !== cur) { cur = d; const m = +d.slice(5, 7), p = pool[pick(m)]; day = p[Math.floor(r() * p.length)]; f = scale * (hot && !pool[m] ? HOT[m] ?? 1 : 1);
      if (shiftKwh) day = shift(day, shiftKwh / f); }
    out[i] = day[hourOf(t)] * f;
  });
  return { load: out, months: have };
}

// Moves up to kwh of evening and night use into 9 AM to 2 PM. Total energy stays the same.
export function shift(day, kwh) {
  const from = [17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4], to = [9, 10, 11, 12, 13], out = [...day];
  const avail = from.reduce((a, x) => a + day[x] * 0.6, 0), move = Math.min(kwh, avail);
  if (!avail) return out;
  from.forEach(x => { out[x] -= day[x] * 0.6 * move / avail; });
  to.forEach(x => { out[x] += move / to.length; });
  return out;
}

/** weather: { times, p } with p = kWh per kWp before calibration. Runs one system size through every year. */
export function longRun({ weather, load, cal, s, kwp, kwh, sell, done }) {
  const n = weather.times.length, pv = new Float64Array(done ? 0 : n);
  if (!done) for (let i = 0; i < n; i++) pv[i] = Math.min(s.pvLimitKw, weather.p[i] * kwp * cal[weather.hour[i]]);
  const r = done ?? simulate({ pv, load, leak: kwh ? s.leak : 0, inverterKw: s.inverterKw, exportLimitKw: sell ? s.inverterKw : 0, bat: batterySpec(s, kwh) });
  const m = weather.months.map(() => ({ buy: 0, sell: 0 }));
  for (let i = 0; i < n; i++) { const o = m[weather.mi[i]]; o.buy += r.buySeries[i]; o.sell += r.sellSeries[i]; }
  const bills = billsWithCredit(m, { tariff: { ...MERALCO_2026_12, exportCredit: s.credit }, scale: s.rateScale, netMetering: sell }).map(b => b.pay);
  const sorted = [...bills].sort((a, b) => a - b), years = n / 8766;
  return { avg: bills.reduce((a, b) => a + b, 0) / bills.length, worst: sorted.at(-1), p90: sorted[Math.floor(sorted.length * 0.9)],
    zero: bills.filter(b => b < 1).length / bills.length, own: r.selfPowered, wastedYear: r.wasted / years, sellYear: r.sell / years, buyYear: r.buy / years };
}

export function indexWeather(times, p) {
  const months = [], mi = new Int32Array(times.length), hour = new Int8Array(times.length), count = {};
  times.forEach(t => { count[t.slice(0, 7)] = (count[t.slice(0, 7)] ?? 0) + 1; });
  const keep = times.map(t => count[t.slice(0, 7)] >= 27 * 24);
  const T = times.filter((_, i) => keep[i]), P = Float64Array.from([...p].filter((_, i) => keep[i]));
  T.forEach((t, i) => { const k = t.slice(0, 7); if (months.at(-1) !== k) months.push(k); mi[i] = months.length - 1; hour[i] = hourOf(t); });
  return { times: T, p: P, months, mi: mi.slice(0, T.length), hour: hour.slice(0, T.length) };
}

// Feeds the home's real use and modelled sun through the simulator and compares with what the grid really supplied.
export function backtest(hours, levels, potential, cal, s) {
  const run = k => {
    const pv = [], load = []; let real = 0;
    hours.forEach(h => { const q = potential.get(h.t.slice(0, 13) + ':00'); if (q == null) return; pv.push(q * s.kwp * cal[k][hourOf(h.t)]); load.push(h.load); real += h.buy; });
    if (pv.length < 24 * 20) return null;
    const r = simulate({ pv, load, leak: s.leak, bat: batterySpec(s), soc0: levels[0].soc ?? 0.35 });
    return { real, predicted: r.buy, error: r.buy / real - 1, days: pv.length / 24, wasted: r.wasted };
  };
  const measured = simulate({ pv: hours.map(h => h.pv), load: hours.map(h => h.load), leak: s.leak, bat: batterySpec(s), soc0: levels[0].soc ?? 0.35 });
  const real = hours.reduce((a, h) => a + h.buy, 0);
  return { low: run('low'), high: run('high'), measured: { real, predicted: measured.buy, error: real ? measured.buy / real - 1 : 0, days: hours.length / 24 } };
}
export { monthlyBill };

// What a real purchase looks like: whole panels, whole batteries, a parts list and a payback.
import { simulate } from './simulate.js';
import { batterySpec, longRun } from './model.js';
import { kitOf, perInput } from './products.js';

export const PANEL = 0.66, UNIT = 5.12, SPARE = 1.1;                 // drawing size of what you own (kWp, kWh), 10% allowance
export const KIT = kitOf();
const pack = (s, kwh, packKw) => packKw ? { ...s, batteryKw: Math.min(s.batteryKw, packKw * kwh) } : s;      // packKw: kW each kWh of a new battery can give

/** One panel size against many battery sizes, through every year of weather. Without selling. */
export function sizeCurve({ weather, load, cal, s, kwp, ks, packKw }) {
  const n = weather.times.length, pv = new Float64Array(n); let made = 0;
  for (let i = 0; i < n; i++) made += pv[i] = Math.min(s.pvLimitKw, weather.p[i] * kwp * cal[weather.hour[i]]);
  return ks.map(kwh => {
    const r = simulate({ pv, load, leak: kwh ? s.leak : 0, inverterKw: s.inverterKw, bat: batterySpec(pack(s, kwh, packKw), kwh), trace: true });
    let full = 0, empty = 0, days = 0;
    for (let i = 0; i < n;) { const d = weather.times[i].slice(0, 10); let hi = 0, lo = 1; for (; i < n && weather.times[i].slice(0, 10) === d; i++) { hi = Math.max(hi, r.socSeries[i]); lo = Math.min(lo, r.socSeries[i]); } days++; if (hi >= 0.98) full++; if (lo <= s.minSoc + 0.01) empty++; }
    const bill = longRun({ weather, load, cal, s, kwp, kwh, sell: false, done: r }).avg;
    return { kwh, bill, waste: r.wasted / days, unused: Math.max(0, kwh * (1 - s.minSoc) - r.discharge / Math.sqrt(s.roundTrip) / days), full: full / days, empty: empty / days, lost: made ? r.wasted / made : 0 };
  });
}

/** What can be bought. Upgrades keep the inverter, so they stop at its panel limit. */
export function options(isNew, s, freeInputs = null, kit = KIT) {
  const max = Math.floor((s.pvMaxKwp - (isNew ? 0 : s.kwp)) / kit.panelKw + 1e-9), cap = Math.min(24, freeInputs == null || isNew ? max : Math.min(max, freeInputs * perInput(kit, s))), panels = [];
  if (isNew) for (let n = 6; n <= Math.max(6, cap); n += 2) panels.push(n); else { panels.push(0); for (let n = 4; n <= cap; n++) panels.push(n); }
  const most = isNew ? Math.max(2, Math.min(8, Math.round(41 / kit.unit))) : Math.max(1, Math.min(6, Math.round(31 / kit.unit))), batteries = Array.from({ length: isNew ? most : most + 1 }, (_, i) => isNew ? i + 1 : i);
  return { panels, batteries };
}
export const sizeOf = (isNew, s, n, m, kit = KIT) => ({ kwp: +((isNew ? 0 : s.kwp) + n * kit.panelKw).toFixed(2), kwh: +((isNew ? 0 : s.kwh) + m * kit.unit).toFixed(2) });
/** Battery sizes for the graph. Every size that can be bought is one of them. */
export function graphSizes(isNew, s, kit = KIT) {
  const base = isNew ? 0 : s.kwh, parts = Math.max(2, Math.round(kit.unit / 2.56)), step = kit.unit / parts, end = Math.max(...options(isNew, s, null, kit).batteries) * parts, out = [];
  for (let j = isNew ? parts : -Math.max(0, Math.floor((base - 2.5) / step)); j <= end; j++) out.push(+(base + j * step).toFixed(2)); return out;
}

// id, name, unit, low, likely, high, life in years, price found in Philippine guides (December 2026)
const PART = {
  panel: ['Solar panel', 'piece', 0, 0, 0, 20], mount: ['Rails, clamps and roof feet', 'panel', 1000, 1500, 2500, 20], cable: ['PV cable, 4 mm², red and black', 'meter', 40, 60, 90, 20], mc4: ['MC4 connectors', 'pair', 50, 80, 150, 20],
  dc: ['DC isolator and surge protector', 'set', 3500, 5000, 8000, 20], ground: ['Grounding wire and lugs', 'set', 1500, 2000, 4000, 20], battery: ['LiFePO4 battery', 'piece', 0, 0, 0, 10], batcable: ['Battery cable, fuse and breaker', 'set', 2500, 4000, 6000, 10],
  inverter: ['Hybrid inverter', 'piece', 10000, 13750, 18750, 12], ac: ['AC breakers, surge protector, wiring', 'set', 10000, 15000, 25000, 20], meter: ['Energy meter with current clamps', 'piece', 3000, 5000, 9000, 20], labor: ['Labor, testing and turn-on', 'job', 0, 0, 0, 20], permit: ['Signed electrical plan and permit', 'job', 8000, 15000, 25000, 20],
};
/** Priced parts list for n panels and m batteries. own = prices typed in by the user, by part id. */
export function partsList(isNew, n, m, { own = {}, inverterKw = 8, kit = KIT, inputVolts = 500 } = {}) {
  const inputs = Math.ceil(n / perInput(kit, { inputVolts })), q = { panel: n, mount: n, cable: 40 * inputs, mc4: 4 * inputs, dc: inputs, ground: n ? 1 : 0, battery: m, batcable: m, inverter: +isNew, ac: +isNew, meter: +isNew, labor: n || m ? 1 : 0, permit: n ? 1 : 0 }, lines = [];
  for (let [id, [name, unit, ...p]] of Object.entries(PART)) {
    if (!q[id]) continue; let [low, likely, high, life, found] = p;
    if (id === 'inverter') [low, likely, high] = [low, likely, high].map(v => v * inverterKw);
    if (id === 'labor') { low = 5000 + 1500 * n + 2000 * m + isNew * 15000; likely = 10000 + 2500 * n + 3000 * m + isNew * 20000; high = 15000 + 4000 * n + 5000 * m + isNew * 30000; }
    if (id === 'panel') { [low, likely, high] = kit.panelPrice; found = kit.panelGuide; name += `, ${kit.panel.w} W`; }
    if (id === 'battery') { [low, likely, high] = kit.batteryPrice; found = kit.batteryGuide; life = kit.good; name += `, ${kit.battery.v} V ${kit.battery.ah} Ah (${kit.unit} kWh)`; }
    const mine = own[id]; if (mine != null) low = likely = high = mine;
    lines.push({ id, name: id === 'inverter' ? `${name}, ${inverterKw} kW` : name, model: id === 'panel' ? kit.panel.name + (kit.panel.edited ? ', edited' : '') : id === 'battery' ? kit.battery.name + (kit.battery.edited ? ', edited' : '') : '', unit, qty: q[id], each: likely, low: low * q[id], likely: likely * q[id], high: high * q[id], life, sure: mine != null || !!found });
  }
  const sum = k => lines.reduce((a, l) => a + l[k], 0) * SPARE;
  return { lines, low: sum('low'), likely: sum('likely'), high: sum('high'), spare: sum('likely') - sum('likely') / SPARE, wear: lines.reduce((a, l) => a + l.likely * SPARE / l.life / 12, 0) };
}

/** The same list in four plain groups, spare allowance included, for the cost bar. */
export const GROUPS = { panels: ['Panels', ['panel', 'mount', 'cable', 'mc4', 'dc', 'ground']], batteries: ['Batteries', ['battery', 'batcable']], inverter: ['Inverter and wiring', ['inverter', 'ac', 'meter']], work: ['Labor and permit', ['labor', 'permit']] };
export const groupOf = id => Object.keys(GROUPS).find(g => GROUPS[g][1].includes(id));
export const costGroups = list => Object.entries(GROUPS).map(([id, [name, ids]]) => ({ id, name, cost: list.lines.filter(l => ids.includes(l.id)).reduce((a, l) => a + l.likely, 0) * SPARE })).filter(g => g.cost > 0);

export function at(curve, kwh) { const e = curve.length - 1, x = Math.max(curve[0].kwh, Math.min(curve[e].kwh, kwh)); let i = curve.findIndex(r => r.kwh >= x - 1e-9); if (i < 1) i = 1; const a = curve[i - 1], b = curve[i], f = (x - a.kwh) / (b.kwh - a.kwh); return Object.fromEntries(Object.keys(a).map(k => [k, a[k] + (b[k] - a[k]) * f])); }
/** What the last whole battery takes off the monthly bill. Null where the graph has no size one battery smaller. */
export const lastSaves = (curve, kwh, unit = UNIT) => kwh - unit >= curve[0].kwh - 1e-9 && kwh <= curve.at(-1).kwh + 1e-9 ? at(curve, kwh - unit).bill - at(curve, kwh).bill : null;
/** Largest battery whose last unit still pays for itself within the given years. */
export function limitFor(curve, unitCost, years, unit = UNIT) { let best = curve[0].kwh; for (let k = best; k <= curve.at(-1).kwh + 1e-9; k += 0.1) { const v = lastSaves(curve, k, unit); if (v == null || v * 12 * years >= unitCost) best = k; else break; } return best; }

/** Cheapest mix each month, counting the bill and the parts wearing out, within the budget. */
export function bestBuild({ isNew, s, curves, budget, own, inverterKw, panels, batteries, kit = KIT }) {
  let best = null, cheapest = Infinity;
  for (const n of panels) for (const m of batteries) { const p = partsList(isNew, n, m, { own, inverterKw, kit, inputVolts: s.inputVolts }); cheapest = Math.min(cheapest, p.likely); if (p.likely > budget) continue; const bill = at(curves.get(n), sizeOf(isNew, s, n, m, kit).kwh).bill, total = bill + p.wear; if (!best || total < best.total) best = { n, m, bill, total, ...p }; }
  return { best, cheapest };
}

/** An average day with one size: 24 hourly means over every year. kW, and battery level at the end of the hour. */
export function typicalDay({ weather, load, cal, s, kwp, kwh, packKw }) {
  const n = weather.times.length, pv = new Float64Array(n); for (let i = 0; i < n; i++) pv[i] = Math.min(s.pvLimitKw, weather.p[i] * kwp * cal[weather.hour[i]]);
  const r = simulate({ pv, load, leak: kwh ? s.leak : 0, inverterKw: s.inverterKw, bat: batterySpec(pack(s, kwh, packKw), kwh), trace: true }), out = Array.from({ length: 24 }, () => ({ pv: 0, load: 0, buy: 0, waste: 0, soc: 0, n: 0 })), eta = Math.sqrt(s.roundTrip);
  for (let i = 0, was = s.minSoc; i < n; i++) { const o = out[weather.hour[i]], d = (r.socSeries[i] - was) * kwh, into = d > 0 ? d / eta : d * eta; was = r.socSeries[i]; o.pv += pv[i]; o.load += load[i]; o.buy += r.buySeries[i]; o.soc += r.socSeries[i]; o.waste += Math.max(0, pv[i] + r.buySeries[i] - load[i] - into); o.n++; }
  return out.map(({ n: k, ...o }) => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, v / Math.max(1, k)])));
}

// Reads iSolarCloud exports. Units and signs come from the header text, never from guesses.
// Sign convention (checked against real exports): Grid > 0 = buying, < 0 = exporting.
// Battery > 0 = discharging, < 0 = charging. PV + Grid + Battery = Load.

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.some(v => v !== ''));
}

const POWER = { pv: /^pv\s*\((k?w)\)$/i, grid: /^grid\s*\((k?w)\)$/i, battery: /^battery\s*\((k?w)\)$/i,
  load: /^load\s*\((k?w)\)$/i, soc: /^battery soc\s*\((%)\)$/i };
const ENERGY = { pv: /^pv\s*\(([km]?wh)\)$/i, buy: /^energy purchase\s*\(([km]?wh)\)$/i, sell: /^feed-in\s*\(([km]?wh)\)$/i,
  charge: /^battery charge\s*\(([km]?wh)\)$/i, discharge: /^battery discharge\s*\(([km]?wh)\)$/i, load: /^load\s*\(([km]?wh)\)$/i };
const SCALE = { w: 1, kw: 1000, wh: 0.001, kwh: 1, mwh: 1000, '%': 1 };

function mapColumns(header, spec) {
  const out = {};
  for (const [key, re] of Object.entries(spec)) {
    const hits = header.map((h, i) => [h.match(re), i]).filter(([m]) => m);
    if (hits.length !== 1) return { missing: key };
    out[key] = { i: hits[0][1], k: SCALE[hits[0][0][1].toLowerCase()] };
  }
  return { cols: out };
}

// An empty or non-numeric cell is missing data. It is never turned into zero.
const num = v => (v === undefined || v === '' || v === '--' || !Number.isFinite(Number(v))) ? null : Number(v);

export function readReport(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('This file has no data rows.');
  const header = rows[0];
  if (!/^time$/i.test(header[0])) throw new Error('The first column must be "Time". Is this an iSolarCloud export?');
  const p = mapColumns(header, POWER), e = mapColumns(header, ENERGY);
  const kind = p.cols ? 'power' : e.cols ? 'daily' : null;
  if (!kind) throw new Error(`Column not found: ${header.length === 6 ? p.missing : e.missing}. Export the Daily or Monthly report from iSolarCloud.`);
  const cols = p.cols ?? e.cols;
  const records = [], problems = [];
  rows.slice(1).forEach((r, n) => {
    const okTime = kind === 'power' ? /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/ : /^\d{4}-\d\d-\d\d$/;
    const rec = { t: r[0] };
    let bad = !okTime.test(r[0]);
    for (const [k, c] of Object.entries(cols)) {
      const v = num(r[c.i]);
      if (v === null) bad = true; else rec[k] = v * c.k;
    }
    if (bad) problems.push({ line: n + 2, reason: 'missing or unreadable value' }); else records.push(rec);
  });
  for (const r of records) {
    const err = kind === 'power' ? r.pv + r.grid + r.battery - r.load
      : r.pv + r.buy + r.discharge - r.sell - r.charge - r.load;
    if (Math.abs(err) > (kind === 'power' ? 50 : 0.35)) problems.push({ t: r.t, reason: 'energy in and out do not match', err });
  }
  return { kind, records, problems };
}

// Turns 5-minute power into daily energy. Coverage below 1 means the day is incomplete.
export function summarizePower(records, stepMin = 5) {
  const days = new Map(), h = stepMin / 60 / 1000, seen = new Set();
  for (const r of records) {
    if (seen.has(r.t)) continue;
    seen.add(r.t);
    const d = r.t.slice(0, 10);
    const o = days.get(d) ?? { t: d, pv: 0, buy: 0, sell: 0, charge: 0, discharge: 0, load: 0, n: 0, minSoc: 101, maxSoc: -1 };
    o.pv += r.pv * h; o.load += r.load * h;
    o.buy += Math.max(0, r.grid) * h; o.sell += Math.max(0, -r.grid) * h;
    o.discharge += Math.max(0, r.battery) * h; o.charge += Math.max(0, -r.battery) * h;
    o.minSoc = Math.min(o.minSoc, r.soc); o.maxSoc = Math.max(o.maxSoc, r.soc); o.n++;
    days.set(d, o);
  }
  return [...days.values()].map(o => ({ ...o, coverage: o.n / (1440 / stepMin) }));
}

export function hoursFromPower(records) {
  const m = new Map(), seen = new Set();
  for (const r of records) {
    if (seen.has(r.t)) continue; seen.add(r.t);
    const k = r.t.slice(0, 13) + ':00', o = m.get(k) ?? { t: k, pv: 0, load: 0, buy: 0, sell: 0, n: 0, soc: null };
    o.pv += r.pv; o.load += r.load; o.buy += Math.max(0, r.grid); o.sell += Math.max(0, -r.grid); o.n++; if (r.soc != null) o.soc = r.soc; m.set(k, o);
  }
  // An hour needs at least 10 of its 12 five-minute readings. Average power in W over an hour equals Wh.
  return [...m.values()].filter(o => o.n >= 10).map(o => ({ t: o.t, pv: o.pv / o.n / 1000, load: o.load / o.n / 1000, buy: o.buy / o.n / 1000, sell: o.sell / o.n / 1000, soc: o.soc }));
}
export function mergeHours(old, add) {
  const m = new Map(old.map(h => [h.t, h]));
  for (const h of add) { const p = m.get(h.t); if (!p || h.soc != null || p.soc == null) m.set(h.t, h); }
  return [...m.values()].sort((a, b) => a.t.localeCompare(b.t));
}

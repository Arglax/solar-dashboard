// Keeps the home's data on this device. Nothing is sent anywhere.
import { DEFAULTS, batteryLevels, calibrate, groupDays, heldBack, emptyNights, backtest } from './engine/model.js';
import { readReport, hoursFromPower, mergeHours } from './engine/ingest.js';
import { unpack, fromOpenMeteo } from './engine/sun.js';

const DB = 'solar-home', KEY = 'home';
const idb = (mode, fn) => new Promise((ok, no) => {
  const o = indexedDB.open(DB, 1);
  o.onupgradeneeded = () => o.result.createObjectStore('kv');
  o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => { o.result.close(); ok(r?.result); }; t.onerror = () => no(t.error); };
});

export const state = { source: 'none', hours: [], settings: { ...DEFAULTS }, tech: null, live: null, collector: false, ready: false };
const subs = new Set();
export const onChange = f => { subs.add(f); return () => subs.delete(f); };
const emit = what => subs.forEach(f => f(what));

let weather = null;
async function loadWeather() {
  if (!weather) { const r = await fetch('data/weather-metro-manila.json'); if (!r.ok) throw new Error('Sun history could not be loaded.'); weather = unpack(await r.json()); }
  return weather;
}
// The packed history ends on a fixed date. Newer days come from the same source, once a day.
async function extendWeather() {
  const last = weather.times.at(-1).slice(0, 10), today = new Date().toISOString().slice(0, 10); if (Date.parse(today) - Date.parse(last) < 3 * 864e5) return false;
  let h = await idb('readonly', o => o.get('recent-weather')).catch(() => null);
  if (h?.on !== today) {
    const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=14.6&longitude=121&start_date=${last}&end_date=${today}&hourly=shortwave_radiation,temperature_2m,wind_speed_10m&wind_speed_unit=ms&timezone=Asia%2FManila`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return false; h = { on: today, hourly: (await r.json()).hourly }; await idb('readwrite', o => o.put(h, 'recent-weather')).catch(() => {});
  }
  const w = fromOpenMeteo(h.hourly), from = weather.times.at(-1), keep = w.times.map((t, i) => [t, w.p[i]]).filter(([t]) => t > from);
  weather = { times: [...weather.times, ...keep.map(k => k[0])], p: Float64Array.from([...weather.p, ...keep.map(k => k[1])]) }; return keep.length > 0;
}
export const getWeather = () => weather;

export function derive() {
  const { hours, settings: s } = state;
  state.levels = hours.length ? batteryLevels(hours, s) : [];
  state.days = groupDays(hours, state.levels);
  state.byDay = new Map(state.days.map(d => [d.d, d]));
  if (hours.length && weather) {
    const from = hours[0].t.slice(0, 13) + ':00', pot = new Map();
    for (let i = weather.times.length - 1; i >= 0 && weather.times[i] >= from; i--) pot.set(weather.times[i], weather.p[i]);
    state.potential = pot;
    state.cal = calibrate(hours, state.levels, pot, s);
    state.held = heldBack(hours, state.levels, pot, state.cal, s);
    state.check = backtest(hours, state.levels, pot, state.cal, s);
    state.nights = emptyNights(hours, state.levels);
  }
  state.version = (state.version ?? 0) + 1;
}
const persist = () => state.source === 'device' ? idb('readwrite', o => o.put({ hours: state.hours, settings: state.settings }, KEY)) : null;
export function setSettings(p) {
  Object.assign(state.settings, p); derive();
  if (state.source === 'device') persist(); else localStorage.setItem('settings-' + state.source, JSON.stringify(p = { ...JSON.parse(localStorage.getItem('settings-' + state.source) ?? '{}'), ...p }));
  emit('settings');
}
export async function importFiles(files) {
  const out = []; let add = [];
  for (const f of files) {
    try {
      const r = readReport(await f.text());
      if (r.kind === 'power') { const h = hoursFromPower(r.records); add = mergeHours(add, h); out.push({ name: f.name, ok: true, text: `${h.length} hours added${r.problems.length ? `, ${r.problems.length} rows skipped or flagged` : ''}` }); }
      else out.push({ name: f.name, ok: false, text: 'This file has daily totals only. Export the Day report, which has a reading every 5 minutes.' });
    } catch (e) { out.push({ name: f.name, ok: false, text: e.message }); }
  }
  if (add.length) { const own = state.source === 'device' ? state.hours : []; if (state.source !== 'device') state.settings = { ...DEFAULTS }; state.source = 'device'; state.tech = null; state.hours = mergeHours(own, add); derive(); await persist(); emit('data'); }
  return out;
}
export async function clearDevice() { await idb('readwrite', o => o.delete(KEY)); location.reload(); }

async function fromCollector() {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return false;
  try { const r = await fetch('api/home', { signal: AbortSignal.timeout(4000) }); if (!r.ok) return false; const j = await r.json(); state.collector = true; state.collectorInfo = j.info;
    if (!j.hours?.length) return false; Object.assign(state, { source: 'collector', hours: j.hours, tech: j.tech ?? null }); state.settings = { ...DEFAULTS, ...j.settings }; return true; } catch { return false; }
}
export async function start() {
  await loadWeather();
  if (!await fromCollector()) {
    const saved = await idb('readonly', o => o.get(KEY)).catch(() => null);
    if (saved?.hours?.length) Object.assign(state, { source: 'device', hours: saved.hours, settings: { ...DEFAULTS, ...saved.settings } });
    else { const j = await (await fetch('data/sample-home.json')).json(); Object.assign(state, { source: 'sample', hours: j.hours.map(([t, pv, load, buy, sell, soc]) => ({ t, pv, load, buy, sell, soc })), settings: { ...DEFAULTS, ...j.settings }, tech: j.tech ?? null }); }
  }
  if (state.source !== 'device') Object.assign(state.settings, JSON.parse(localStorage.getItem('settings-' + state.source) ?? '{}'));
  derive(); state.ready = true; emit('data');
  if (state.collector) poll();
  if (await extendWeather().catch(() => false)) { derive(); emit('data'); }
}
async function poll() {
  try { const r = await fetch('api/live', { signal: AbortSignal.timeout(5000) }); state.live = r.ok ? await r.json() : null; } catch { state.live = null; }
  emit('live'); setTimeout(poll, document.hidden ? 60000 : 10000);
}

let worker, seq = 0, inited = null; const wait = new Map();
export async function size(cells, { sell, use = { scale: 1, shiftKwh: 0 } }) {
  if (!worker) { worker = new Worker(new URL('./engine/sizing-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { const w = wait.get(data.id); wait.delete(data.id); data.error ? w[1](new Error(data.error)) : w[0](data.out); }; }
  const ask = m => new Promise((ok, no) => { m.id = ++seq; wait.set(m.id, [ok, no]); worker.postMessage(m); });
  if (inited !== state.version) { inited = state.version; await ask({ type: 'init', times: weather.times, p: weather.p, days: state.days, hours: state.hours, cal: { low: state.cal.low, high: state.cal.high } }); }
  return ask({ cells, sell, use, s: state.settings });
}

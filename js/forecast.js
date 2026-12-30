// Seven days ahead: weather forecast, this home's calibration and its recent use.
import { state } from './store.js';
import { fromOpenMeteo } from './engine/sun.js';
import { simulate } from './engine/simulate.js';
import { batterySpec, hourOf } from './engine/model.js';
let cache = null;
export async function forecast() {
  if (state.source === 'sample') return null;
  if (!cache || Date.now() - cache.at > 36e5) {
    const u = 'https://api.open-meteo.com/v1/forecast?latitude=14.6&longitude=121&hourly=shortwave_radiation,temperature_2m,wind_speed_10m&wind_speed_unit=ms&timezone=Asia%2FManila&forecast_days=8';
    const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('forecast'); cache = { at: Date.now(), w: fromOpenMeteo((await r.json()).hourly) };
  }
  return project(cache.w, state);
}
export function project({ times, p }, st) {
  const full = st.days.filter(d => d.n === 24).slice(-21); if (full.length < 7) return null;
  const prof = Array(24).fill(0); full.forEach(d => d.idx.forEach(i => { prof[hourOf(st.hours[i].t)] += st.hours[i].load / full.length; }));
  const a = times.findIndex(t => t.endsWith('00:00')), T = times.slice(a), n = Math.floor(T.length / 24) * 24, k = Array.from({ length: 24 }, (_, x) => (st.cal.low[x] + st.cal.high[x]) / 2);
  const pv = T.slice(0, n).map((t, i) => p[a + i] * st.settings.kwp * k[hourOf(t)]), load = T.slice(0, n).map(t => prof[hourOf(t)]);
  const r = simulate({ pv, load, leak: st.settings.leak, bat: batterySpec(st.settings), inverterKw: st.settings.inverterKw, soc0: st.settings.minSoc }), out = [];
  for (let i = 0; i < n; i += 24) { const s = A => A.slice(i, i + 24).reduce((x, y) => x + y, 0); out.push({ d: T[i].slice(0, 10), solar: s(pv), load: s(load), buy: s([...r.buySeries]) }); }
  return out.slice(0, 7);
}

import { indexWeather, longLoad, longRun } from './model.js';
import { sizeCurve, typicalDay } from './build.js';
let ctx = null;
onmessage = ({ data: q }) => {
  try {
    if (q.type === 'init') { ctx = { weather: indexWeather(q.times, q.p), days: q.days, hours: q.hours, cal: q.cal, loads: new Map() }; postMessage({ id: q.id, ok: true }); return; }
    const load = hot => {
      const k = JSON.stringify([hot, q.use.scale, q.use.shiftKwh]);
      if (!ctx.loads.has(k)) { if (ctx.loads.size > 6) ctx.loads.clear(); ctx.loads.set(k, longLoad(ctx.weather.times, ctx.days, ctx.hours, { hot, ...q.use }).load); }
      return ctx.loads.get(k);
    };
    if (q.type === 'curve') { const c = { weather: ctx.weather, load: load(true), cal: ctx.cal.low, s: q.s }; postMessage({ id: q.id, out: q.day ? typicalDay({ ...c, kwp: q.kwp, kwh: q.kwh, packKw: q.packKw }) : q.ks ? sizeCurve({ ...c, kwp: q.kwp, ks: q.ks, packKw: q.packKw }) : longRun({ ...c, kwp: 0, kwh: 0, sell: false }).avg }); return; }
    const out = q.cells.map(([kwp, kwh]) => ({ kwp, kwh,
      cautious: longRun({ weather: ctx.weather, load: load(true), cal: ctx.cal.low, s: q.s, kwp, kwh, sell: q.sell }),
      good: longRun({ weather: ctx.weather, load: load(false), cal: ctx.cal.high, s: q.s, kwp, kwh, sell: q.sell }) }));
    postMessage({ id: q.id, out });
  } catch (e) { postMessage({ id: q.id, error: e.message }); }
};

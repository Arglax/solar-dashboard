// The panel and battery on the Planner: pick a model, read its datasheet, or type your own values.
import { esc } from './charts.js';
import { tt } from './help.js';
import { PANELS, BATTERIES, PANEL_FIELDS, BATTERY_FIELDS, product, kitOf, panelChecks, batteryChecks } from './engine/products.js';

const KINDS = { panel: [PANELS, PANEL_FIELDS], battery: [BATTERIES, BATTERY_FIELDS] }, open = { panel: false, battery: false };
const saved = (() => { try { return JSON.parse(localStorage.getItem('kit')) ?? {}; } catch { return {}; } })();
export const kit = () => kitOf(product(...KINDS.panel, saved.panel), product(...KINDS.battery, saved.battery));
const keep = () => localStorage.setItem('kit', JSON.stringify(saved));
const num = v => v.toLocaleString('en', { maximumFractionDigits: 2 }), OK = '<path d="m4 10.5 4 4 8-9"/>', NO = '<path d="M10 4v7M10 15.2v.2"/>';

/** Model choice, placed under a slider. */
export const picker = (kind, k) => `<select data-pick="${kind}" aria-label="${kind === 'panel' ? 'Panel model' : 'Battery model'}">${KINDS[kind][0].map(p => `<option value="${p.id}"${p.id === k[kind].id ? ' selected' : ''}>${esc(p.name)}, ${kind === 'panel' ? `${p.w} W` : `${num(+(p.v * p.ah / 1000).toFixed(2))} kWh`}${p.id === k[kind].id && k[kind].edited ? ' (edited)' : ''}</option>`).join('')}</select>`;

export function card(kind, k, { s, n, m, isNew }) {
  const p = k[kind], fields = KINDS[kind][1], edit = open[kind], count = kind === 'panel' ? n : m;
  const extra = kind === 'panel' ? [['Efficiency', `${k.efficiency.toFixed(1)}%`], n && ['Roof space', `${Math.ceil(n * k.area)} m²`], n && ['Total weight', `${num(Math.round(n * p.kg))} kg`]] : [['Energy stored', `${num(k.unit)} kWh`], ['You can use', `${(k.unit * (1 - Math.max(s.minSoc, 1 - p.dod / 100))).toFixed(1)} kWh`], m && ['Total weight', `${num(Math.round(m * p.kg))} kg`]];
  const checks = kind === 'panel' ? panelChecks(k, s, n) : batteryChecks(k, s, m, isNew);
  return `<div class="bar-row top"><h2>${tt(kind === 'panel' ? 'The panel' : 'The battery')}</h2>${p.edited ? '<span class="tag warn">Edited by you</span>' : '<span class="tag">Datasheet values</span>'}</div><p><b>${esc(p.name)}</b></p><p class="m">${esc(p.note)}. <a data-src href="${esc(p.src)}" target="_blank" rel="noopener noreferrer">${kind === 'panel' || p.src.endsWith('.pdf') ? 'Datasheet' : 'Maker\'s page'}</a></p>
  <dl class="spec${edit ? ' edit' : ''}">${fields.map(([key, label, unit, lo, hi, step]) => `<div${p.edits[key] != null ? ' class="mine"' : ''}><dt>${tt(label)}</dt><dd>${edit ? `<input type="number" data-spec="${kind}.${key}" min="${lo}" max="${hi}" step="${step}" value="${p[key]}" inputmode="decimal" aria-label="${esc(label)}, ${unit}"><span>${unit}</span>` : `${num(p[key])}${unit[0] === '%' ? '' : ' '}${unit}`}</dd></div>`).join('')}${extra.filter(Boolean).map(([label, v]) => `<div class="sum"><dt>${tt(label)}</dt><dd>${v}</dd></div>`).join('')}</dl>
  <div class="bar-row left noprint"><button type="button" class="btn" data-edit="${kind}" aria-pressed="${edit}">${edit ? 'Done editing' : 'Edit these values'}</button>${p.edited ? `<button type="button" class="btn" data-undo="${kind}">Back to datasheet</button>` : ''}</div>
  <ul class="checks">${checks.map(([ok, a, b]) => `<li class="${ok ? 'ok' : 'no'}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ok ? OK : NO}</svg><div><b>${a}</b><small>${b}</small></div></li>`).join('')}</ul>`;
}

/** changed(kind, price): the model or a value changed. price is true when typed prices for that part no longer apply. */
export function listen(root, changed, redraw) {
  root.addEventListener('change', e => {
    const kind = e.target.dataset?.pick; if (kind) { saved[kind] = { id: e.target.value }; keep(); return changed(kind, true); }
    const at = e.target.dataset?.spec; if (!at) return; const [k, key] = at.split('.'), [, , , lo, hi] = KINDS[k][1].find(f => f[0] === key), v = +e.target.value;
    if (e.target.value === '' || !(v >= lo && v <= hi)) { e.target.value = kit()[k][key]; e.target.setCustomValidity(`Between ${lo} and ${hi}`); e.target.reportValidity(); setTimeout(() => e.target.setCustomValidity(''), 1500); return; }
    saved[k] = { id: kit()[k].id, edits: { ...saved[k]?.edits, [key]: v } }; keep(); changed(k, false);
  });
  root.addEventListener('click', e => {
    const a = e.target.closest?.('[data-edit]'); if (a) { open[a.dataset.edit] = !open[a.dataset.edit]; redraw(); root.querySelector(`[data-edit=${a.dataset.edit}]`)?.focus({ preventScroll: true }); }
    const b = e.target.closest?.('[data-undo]'); if (b) { delete saved[b.dataset.undo]?.edits; keep(); changed(b.dataset.undo, false); }
  });
}

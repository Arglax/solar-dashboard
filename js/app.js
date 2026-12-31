import { state, start, onChange, importFiles, setSettings, clearDevice } from './store.js';
import { esc, hideTip } from './charts.js';
import { monthlyBill } from './engine/tariff.js';
import { WHY } from './family.js';
import { time12 } from './format.js';
import { tt, startHelp, setHelp } from './help.js';
import { familySettings } from './settings-family.js';
import { setup, installed, isIOS } from './install.js';
const V = { live: ['Dashboard', '<path d="M3 11 12 4l9 7M5 10v10h14V10M13 11l-3 4h4l-3 4"/>'], history: ['History', '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'], planner: ['Planner', '<rect x="3" y="7" width="16" height="11" rx="2"/><path d="M22 11v3M11 9l-3 4h4l-3 4"/>'], news: ['News', '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-3 2M8 9h5M8 13h5"/>'], reports: ['Reports', '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3"/>'] };
const nav = document.getElementById('nav'), root = document.getElementById('view'), $ = q => document.querySelector(q);
nav.insertAdjacentHTML('beforeend', Object.entries(V).map(([k, [n, i]]) => `<a href="#/${k}" data-k="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${i}</svg>${n}</a>`).join(''));
let cur = null, token = 0;
const lastReading = () => { const h = state.hours.at(-1).t, n = +h.slice(11, 13) + 1; return `${new Date(h.slice(0, 10) + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}, ${n === 24 ? 'midnight' : `${n % 12 || 12} ${n < 12 ? 'AM' : 'PM'}`}`; };
async function route() {
  if (!state.ready) return; const [, k = 'live', arg] = location.hash.split('/'), key = V[k] || k === 'join' ? k : 'live', me = ++token; hideTip(); setHelp(false);
  const m = await import(`./views/${key}.js`); if (me !== token) return; const same = root.dataset.k === key; cur?.destroy?.(); root.dataset.k = key;
  nav.querySelectorAll('a').forEach(a => a.dataset.k === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); document.title = V[key] ? `${V[key][0]} | Solar home` : 'Solar home';
  root.innerHTML = ''; const v = document.createElement('div'); v.className = 'view'; root.append(v); cur = m.render(v, arg && decodeURIComponent(arg)) ?? null;
  if (state.source === 'family' && state.familyError && key !== 'join') v.insertAdjacentHTML('afterbegin', `<p class="note noprint">${state.familyError === 'offline' ? '' : `${esc(WHY[state.familyError])} `}You are looking at saved readings, up to ${lastReading()}.${state.familyError === 'offline' ? ' Your solar system is fine. This phone just cannot reach the newest readings right now, and will try again by itself.' : ''}</p>`);
  if (state.source === 'sample' && key !== 'join') v.insertAdjacentHTML('afterbegin', '<p class="note noprint">This is a made-up sample home. Open Settings to add your own readings or a family link.</p>');
  if (!same) scrollTo(0, 0);
}
addEventListener('hashchange', () => { if (location.hash.startsWith('#/join/')) location.reload(); else route(); });   // a new family link starts the page again
 onChange(w => { if (w === 'live') { const first = state.live?.ok && !root.dataset.liveSeen; if (first && (root.dataset.k ?? 'live') === 'live' && !location.hash.split('/')[2]) { root.dataset.liveSeen = 1; route(); } else cur?.live?.(); } else route(); });
let rz; let lastW = innerWidth; addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => cur?.resize?.(), 120); });

const ICON = { light: '<circle cx="10" cy="10" r="3.4"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4"/>', dark: '<path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7z"/>' };
const mq = matchMedia('(prefers-color-scheme: dark)'), saved = () => localStorage.getItem('theme');
function theme() { const t = saved() ?? (mq.matches ? 'dark' : 'light'); document.documentElement.dataset.theme = t; const b = $('#theme'); b.innerHTML = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[t === 'dark' ? 'light' : 'dark']}</svg>`; b.setAttribute('aria-label', `Switch to ${t === 'dark' ? 'light' : 'dark'} mode`); $('meta[name=theme-color]').content = t === 'dark' ? '#12161b' : '#f3f4f6'; window.SolarApp?.dark(t === 'dark'); cur?.theme?.(); }
$('#theme').onclick = () => { localStorage.setItem('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); theme(); }; mq.addEventListener('change', theme); theme();

const dlg = $('#settings'); $('#open').onclick = () => { setHelp(false); fill(); dlg.showModal(); }; $('#close').onclick = () => dlg.close(); startHelp(); for (const e of dlg.querySelectorAll('h3, #form > label.q > span')) e.innerHTML = tt(e.textContent);
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
const FIELDS = [['kwp', 'Solar panels, total', 'kWp', 0.3, 100, 0.01], ['kwh', 'Battery size', 'kWh', 0.5, 200, 0.1], ['minSoc', 'Battery reserve', '%', 0, 60, 1], ['credit', 'Credit for power you sell', '₱ per kWh', 0, 20, 0.1], ['inverterKw', 'Inverter output', 'kW', 1, 100, 0.1], ['pvMaxKwp', 'Most panels the inverter accepts', 'kWp', 1, 200, 0.1], ['pvLimitKw', 'Most panel power it can use', 'kW', 1, 200, 0.1], ['inputVolts', 'Highest voltage per panel input', 'V', 100, 1500, 1], ['inputAmps', 'Highest current per panel input', 'A', 5, 60, 0.1]];
function fill() {
  familySettings($('#family')); $('#own').hidden = state.source === 'family';
  const s = state.settings; $('#fields').innerHTML = FIELDS.map(([k, n, u, lo, hi, st]) => `<label class="q"><span>${tt(n)}<small>${u}</small></span><input type="number" name="${k}" min="${lo}" max="${hi}" step="${st}" required value="${k === 'minSoc' ? Math.round(s.minSoc * 100) : s[k]}" style="width:100%;margin-top:6px"></label>`).join('');
  const c = $('#conn'); c.innerHTML = state.collector ? `<p>${state.live?.ok ? `Reading your inverter live. Last reading ${esc(time12(state.live.at))}.` : esc(state.collectorInfo?.inverterHost ? 'The inverter is set up but not answering. Is this computer on your home Wi-Fi?' : 'Your inverter is not connected yet. Do this while on your home Wi-Fi.')}</p>${state.live?.ok ? '' : '<button class="btn p" type="button" id="find" style="margin-top:10px">Find my inverter</button><p id="found" role="status" style="margin-top:10px"></p>'}` : state.source === 'family' ? `<p>${state.live ? `Last live reading from home: ${esc(time12(state.live.at))}.` : 'Live readings are not set up yet. They start once the inverter is linked on the home computer (Settings, then Find my inverter). Everything else works without them.'}</p>` : '<p>Live readings need the home collector on a computer at home. Steps are in the project page.</p>';
  c.querySelector('#find')?.addEventListener('click', async e => { const b = e.target, out = c.querySelector('#found'); b.disabled = true; out.textContent = 'Looking on your home network. This takes under a minute.'; try { const r = await (await fetch('api/find', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json(); out.textContent = r.found ? `Connected to ${r.found.model} at ${r.found.host}. Live readings start in a few seconds.` : r.error ?? 'No Sungrow inverter answered on this network.'; } catch { out.textContent = 'The search could not run. Is the collector still open?'; } b.disabled = false; });
}
$('#form').onsubmit = e => { e.preventDefault(); const p = {}; for (const [k] of FIELDS) p[k] = +e.target.elements[k].value / (k === 'minSoc' ? 100 : 1); const kw = +$('#bk').value, pay = +$('#bp').value; if (kw > 0 && pay > 0) p.rateScale = pay / monthlyBill(kw); setSettings(p); dlg.close(); };
async function take(files) { const out = $('#imp'); if (!dlg.open) { fill(); dlg.showModal(); } out.textContent = 'Reading files.'; const r = await importFiles([...files]); out.innerHTML = r.map(x => `<b>${esc(x.name)}</b>: ${esc(x.text)}`).join('<br>'); }
$('#file').onchange = e => { take(e.target.files); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); }); addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (e.dataTransfer.files.length) take(e.dataTransfer.files); });
$('#wipe').onclick = () => { if (confirm('Remove the readings saved in this browser? Your original files are not touched.')) clearDevice(); };
// An icon added from a family link opens at that link. Go straight to the dashboard once the home is loaded.
start().then(() => { setup(!state.collector); if (location.hash.startsWith('#/join/') && !isIOS && !state.joinError) history.replaceState(null, '', '#/join'); if (location.hash.startsWith('#/join/') && installed && state.source === 'family' && !state.joinError && localStorage.getItem('met')) location.replace('#/live'); if (state.source === 'family') localStorage.setItem('met', '1'); }).catch(e => { root.innerHTML = `<div class="view"><div class="c empty"><h1>The dashboard could not start</h1><p style="margin-top:8px">${esc(e.message)} Reload the page to try again.</p></div></div>`; });

// "What if I buy this?": slide a size or let the page pick one, and see at once if the money is well spent.
import { state, curveFor, typicalDayFor, billWithoutSolar } from '../store.js';
import { buildScene, panelsOwned } from '../buildscene.js';
import { esc } from '../charts.js';
import { kwh as kwhText, peso } from '../format.js';
import { saveCsv } from '../install.js';
import { tt, tagged } from '../help.js';
import { kit, picker, card, listen } from '../specs.js';
import { options, sizeOf, graphSizes, partsList, at, lastSaves, limitFor, bestBuild, costGroups, groupOf } from '../engine/build.js';

const CAP = 1000000, thousands = v => peso(Math.round(v / 1000) * 1000), years = v => v > 40 || !(v > 0) ? 'more than 40 years' : v < 1.5 ? 'about 1 year' : `about ${Math.round(v)} years`;
const ICON = ['<circle cx="14" cy="14" r="12"/><path d="m8.5 14.5 4 4 7.5-8.5"/>', '<path d="M14 3 26 25H2z"/><path d="M14 11v6M14 20.8v.2"/>', '<circle cx="14" cy="14" r="12"/><path d="m9.5 9.5 9 9M18.5 9.5l-9 9"/>'];
const own = (() => { try { return JSON.parse(localStorage.getItem('part-prices')) ?? {}; } catch { return {}; } })();
const mem = { isNew: false, n: 0, m: 0, budget: { false: 300000, true: 600000 }, best: null, finding: false };
let cache = { version: null, curves: null, none: null };

export const tabs = on => `<div class="seg noprint" style="margin-top:14px" role="group" aria-label="Planner view"><button data-go="" aria-pressed="${on === 'buy'}">What if I buy this?</button><button data-go="/sizes" aria-pressed="${on === 'sizes'}">Compare every size</button></div>`;
document.addEventListener('click', e => { const g = e.target.closest?.('[data-go]'); if (g) location.hash = `#/planner${g.dataset.go}`; });

export function render(root) {
  const s = state.settings, free = state.tech?.strings?.filter(x => !x.used).length ?? null, $ = q => root.querySelector(q), qty = l => `${l.qty} ${l.unit}${l.qty === 1 ? '' : 's'}`;
  if (cache.version !== state.version) { cache = { version: state.version, curves: new Map(), days: new Map(), none: null }; mem.best = null; }
  root.innerHTML = `<div class="head"><h1>What if I buy this?</h1><p>Tested against 11 years of weather and your own daily use, in the cautious case, without selling power.</p>${tabs('buy')}</div>
  <div class="c live w7 stretch" id="scene"></div>
  <div class="c w5 stretch"><div class="seg full" id="md" role="group" aria-label="What to plan"><button data-v="">Upgrade mine</button><button data-v="1">Whole new system</button></div>
   <label class="q" style="margin-top:8px"><span>${tt('Most I can spend')}<b id="budv"></b></span><input type="range" id="bud" min="50000" max="${CAP}" step="25000"></label><button class="btn p" id="find" style="width:100%">Find the best build</button><p id="msg" role="status" style="margin-top:8px"></p>
   <h2 class="next">${tt('Or try your own')}</h2><label class="q"><span>${tt('Panels')}<b id="pv"></b></span><input type="range" id="p" min="0" step="1"></label><div id="pickp"></div><p class="m" id="pnote"></p><label class="q"><span>${tt('Batteries')}<b id="bv"></b></span><input type="range" id="b" min="0" step="1"></label><div id="pickb"></div></div>
  <div class="c result" id="out"><h2>Working through 11 years of weather</h2><p class="m">This takes a moment.</p></div>
  <div class="c w6 stretch" id="specp"></div><div class="c w6 stretch" id="specb"></div>
  <div class="c w6 stretch"><h2>${tt('Is the last battery worth it?')}</h2><p class="m" id="c1t"></p><svg class="ch pickable" id="c1" aria-hidden="true"></svg></div>
  <div class="c w6 stretch"><h2>${tt('What goes unused on a normal day')}</h2><p class="m">Too small a battery wastes sun. Too big a battery sits unused.</p><p class="m lg"><span><i style="background:var(--sun)"></i>Sun with nowhere to go</span><span><i style="background:var(--bat)"></i>Battery space not used</span></p><svg class="ch pickable" id="c2" aria-hidden="true"></svg></div>
  <div class="c"><h2>${tt('Parts list and cost')}</h2><div id="bom"></div></div>`;
  const step = (list, now, by) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(now) + by))];
  const scene = buildScene($('#scene'), { onPanels: by => { mem.n = step(opt.panels, mem.n, by); show(); }, onBatteries: by => { mem.m = step(opt.batteries, mem.m, by); controls(); paint(); } });
  let K = kit(), opt, curve = null, run = 0, dayRun = 0, lit = null;
  const size = (n, m) => sizeOf(mem.isNew, s, n, m, K), packKw = () => mem.isNew ? K.packKw / K.unit : undefined;
  const curves = () => { const k = `${mem.isNew}|${K.key}`; if (!cache.curves.has(k)) cache.curves.set(k, new Map()); return cache.curves.get(k); }, load = async n => { const c = curves(); if (!c.has(n)) c.set(n, await curveFor(size(n, 0).kwp, graphSizes(mem.isNew, s, K), packKw())); return c.get(n); };
  const list = (n, m) => partsList(mem.isNew, n, m, { own, inverterKw: s.inverterKw, kit: K, inputVolts: s.inputVolts });
  // The first battery of a job also pays for the installer's visit.
  const batteryCost = m => list(mem.n, m).likely - list(mem.n, m - 1).likely;

  function controls() {
    opt = options(mem.isNew, s, free, K); if (!opt.panels.includes(mem.n)) mem.n = opt.panels[0]; if (!opt.batteries.includes(mem.m)) mem.m = opt.batteries[0];
    const z = size(mem.n, mem.m), b = mem.budget[mem.isNew], all = mem.isNew ? '' : ' in all', add = v => mem.isNew ? `${v}, ` : v ? `+${v}, ` : '';
    root.querySelectorAll('#md button').forEach(e => e.setAttribute('aria-pressed', !!e.dataset.v === mem.isNew)); $('#bud').value = b; $('#budv').textContent = b >= CAP ? 'no limit' : peso(b);
    $('#p').max = opt.panels.length - 1; $('#p').value = opt.panels.indexOf(mem.n); $('#p').disabled = opt.panels.length < 2; $('#b').max = opt.batteries.length - 1; $('#b').value = opt.batteries.indexOf(mem.m);
    $('#pv').textContent = `${add(mem.n)}${z.kwp} kWp${all}`; $('#bv').textContent = `${add(mem.m)}${+z.kwh.toFixed(1)} kWh${all}`; $('#p').setAttribute('aria-valuetext', $('#pv').textContent); $('#b').setAttribute('aria-valuetext', $('#bv').textContent);
    scene.show({ isNew: mem.isNew, have: mem.isNew ? 0 : panelsOwned(s.kwp), haveKwh: mem.isNew ? 0 : s.kwh, n: mem.n, m: mem.m, minN: opt.panels[0], maxAdd: opt.panels.at(-1), minM: opt.batteries[0], canAdd: mem.m < opt.batteries.at(-1), kwp: z.kwp, kwh: z.kwh, date: new Date().toLocaleDateString('en-CA') });
    $('#pnote').textContent = opt.panels.length < 2 ? (free === 0 ? 'Every panel input on your inverter is in use.' : 'Your inverter has no room for another row of panels.') : ''; specs();
  }
  function specs() {
    const at = document.activeElement?.dataset, on = at?.spec && `[data-spec="${at.spec}"]` || at?.pick && `[data-pick="${at.pick}"]` || at?.h && document.activeElement.closest('#specp,#specb') && `.spec [data-h="${at.h}"]`, x = { s, n: mem.n, m: mem.m, isNew: mem.isNew };
    $('#pickp').innerHTML = picker('panel', K); $('#pickb').innerHTML = picker('battery', K); $('#specp').innerHTML = card('panel', K, x); $('#specb').innerHTML = card('battery', K, x); if (on) $(on)?.focus({ preventScroll: true });
  }
  function paint() {
    if (!curve || cache.none == null) return; const { isNew, n, m } = mem, z = size(n, m), k = z.kwh, r = at(curve, k), cost = batteryCost(Math.max(1, m)), nextCost = batteryCost(m + 1), L1 = limitFor(curve, cost, K.good, K.unit), L2 = Math.max(L1, limitFor(curve, cost, K.near, K.unit)), c = list(n, m), same = !isNew && !n && !m;
    const last = lastSaves(curve, k, K.unit), next = lastSaves(curve, k + K.unit, K.unit), v = k <= L1 + 1e-6 ? 0 : k <= L2 + 1e-6 ? 1 : 2, room = Math.max(0, Math.floor((L1 - k) / K.unit + 1e-6)), save = (isNew ? cache.none : cache.now) - r.bill, back = c.likely / (save * 12), best = mem.best && mem.best.n === n && mem.best.m === m;
    const nextY = next == null ? '' : ` One more would take ${years(nextCost / (next * 12))} to pay for itself.`, say = [room > 1 ? `You could add up to ${room} more batteries before it stops paying off.` : room ? `One more battery would still pay off, in ${years(nextCost / (next * 12))}. Past that, it stops paying off.` : `This battery fits these panels.${nextY}`, `The last battery takes ${years(cost / (last * 12))} to pay for itself. Its warranty is ${K.good}.`, `The last battery takes ${years(cost / (last * 12))} to pay for itself. ${r.full < .6 ? 'Your panels cannot fill it on most days.' : 'Your home does not need that much at night.'}`][v];
    scene.chip(v, `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[v]}</svg><span>${['Still good', 'Nearing the limit', 'Overspending'][v]}<small>${peso(r.bill)} a month</small></span>`); averageDay(z, r);
    const lo = curve[0].kwh, hi = curve.at(-1).kwh, pos = x => Math.max(0, Math.min(100, (x - lo) / (hi - lo) * 100)), pin = (x, t, cl) => { const p = pos(x); return `<span class="pin ${cl}" style="left:${p}%"><em style="transform:translateX(${p < 16 ? -20 : p > 84 ? -80 : -50}%)">${t}</em></span>`; }, kt = `${+k.toFixed(1)} kWh`;
    const was = root.querySelector('.gauge .pin.up')?.style.left; $('#out').innerHTML = `<div><div class="verdict v${v}" role="status">${best ? '<span class="tag">Best build for this budget</span>' : ''}<h2><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[v]}</svg>${['Still good', 'Nearing the limit', 'Overspending'][v]}</h2><p>${say}</p>${r.lost > .2 ? `<p>About ${Math.round(r.lost * 100)}% of the sun would have nowhere to go until you can sell it.</p>` : ''}</div>
    <div class="gauge" aria-hidden="true"><div class="bar"><i class="zg" style="width:${pos(L1)}%"></i><i class="zw" style="width:${pos(L2) - pos(L1)}%"></i><i class="zb"></i></div>${pin(k, (same ? 'You now, ' : '') + kt, 'up')}${isNew || same ? '' : pin(s.kwh, 'You now', 'dn')}<div class="bar-row m" style="margin-top:${isNew || same ? 8 : 30}px"><span>Smaller battery</span><span>Bigger battery</span></div></div></div>
    <div class="facts">${[['Cost', same ? 'nothing' : c.low === c.high ? peso(c.likely) : `${thousands(c.low)} to ${thousands(c.high)}`], ['Average bill', `${peso(r.bill)} a month`], ['Pays for itself in', same ? '--' : save < 5 || back > 40 ? 'more than 40 years' : `${back.toFixed(1)} years`], ['Battery fills up', `${Math.round(r.full * 100)} of 100 days`], ['Battery runs out', `${Math.round(r.empty * 100)} of 100 nights`], ['Sun wasted', `${Math.round(r.lost * 100)}%`]].map(([a, b]) => `<div><small>${tt(a)}</small><strong>${b}</strong></div>`).join('')}</div>`;
    if (was && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const p = root.querySelector('.gauge .pin.up'); p.animate([{ left: was }, { left: p.style.left }], { duration: 350, easing: 'ease-out' }); }
    const per = cost / K.good / 12; $('#c1t').textContent = `The curve is what the last battery takes off your monthly bill. The dashed line is what it costs you per month over ${K.good} years, ${peso(per)}. Where they cross, the sweet spot ends.`;
    const rows = curve.map(x => ({ ...x, save: lastSaves(curve, x.kwh, K.unit) })), saves = rows.filter(x => x.save != null), top = Math.max(per * 1.5, ...saves.map(x => x.save));
    graph($('#c1'), saves, [['save', '--act', peso]], k, [lo, L1, L2, hi], nice(top), peso, per, k => lastSaves(curve, k, K.unit)); graph($('#c2'), rows, [['waste', '--sun', x => kwhText(x)], ['unused', '--bat', x => kwhText(x)]], k, [lo, L1, L2, hi], nice(Math.max(4, ...rows.map(x => Math.max(x.waste, x.unused)))), x => `${+x.toFixed(1)} kWh`);
    parts(c, same);
  }
  async function averageDay(z, r) { const me = ++dayRun, key = `${z.kwp}/${z.kwh}/${packKw()}`; try { if (!cache.days.has(key)) cache.days.set(key, await typicalDayFor(z.kwp, z.kwh, packKw())); if (me === dayRun && root.isConnected) scene.day(cache.days.get(key), r.unused / z.kwh); } catch { /* the picture simply keeps its last day */ } }
  const nice = v => { const p = 10 ** Math.floor(Math.log10(v / 4)); return [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 10].map(x => x * p * 4).find(x => x >= v - 1e-9); };
  function graph(el, rows, series, k, [lo, L1, L2, hi], top, axis, line, value) {
    const W = Math.max(280, el.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(el.parentElement).paddingLeft)), H = 250, l = 64, rr = 12, t = 24, bt = 32, x = v => l + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (W - l - rr), y = v => t + (1 - Math.max(0, Math.min(v, top)) / top) * (H - t - bt); let o = '';
    [[lo, L1, 0, 'Good'], [L1, L2, 1, ''], [L2, hi, 2, 'Overspending']].forEach(([a, b, c, n]) => { const w = x(b) - x(a); if (w <= 0) return; o += `<rect class="zone${c}" x="${x(a)}" y="${t}" width="${w}" height="${H - t - bt}"/>`; if (n && w > (c ? 92 : 40)) o += `<text x="${x(a) + 6}" y="${t - 8}">${n}</text>`; });
    for (let i = 0; i <= 4; i++) { const v = top * i / 4; o += `<line class="ln" x1="${l}" x2="${W - rr}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${axis(v)}</text>`; }
    for (let v = Math.ceil(lo / 10) * 10, d = W < 420 ? 20 : 10; v <= hi; v += d) o += `<text x="${x(v)}" y="${H - 10}" text-anchor="${x(v) > W - 50 ? 'end' : 'middle'}">${v} kWh</text>`;
    if (line) o += `<line x1="${l}" x2="${W - rr}" y1="${y(line)}" y2="${y(line)}" stroke="var(--ink)" stroke-dasharray="5 5" stroke-width="1.5"/>`;
    for (const [key, col] of series) o += `<path fill="none" stroke="var(${col})" stroke-width="2.5" stroke-linejoin="round" d="${rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.kwh).toFixed(1)} ${y(r[key]).toFixed(1)}`).join('')}"/>`;
    o += `<line x1="${x(k)}" x2="${x(k)}" y1="${t}" y2="${H - bt}" stroke="var(--ink)" stroke-width="2"/>`; const r = at(curve, k), vals = series.map(([key]) => value ? value(k) : r[key]), right = x(k) < W * .6;
    series.forEach(([, col, f], i) => { const v = vals[i]; if (v == null) return; const up = vals.length < 2 || v > vals[1 - i] || (v === vals[1 - i] && !i), ty = Math.max(t + 14, Math.min(H - bt - 6, y(v) + (up ? -11 : 21))); o += `<circle cx="${x(k)}" cy="${y(v)}" r="6" fill="var(${col})" stroke="var(--card)" stroke-width="2"/><text class="v halo" x="${x(k) + (right ? 12 : -12)}" y="${ty}" text-anchor="${right ? 'start' : 'end'}">${f(v)}</text>`; });
    el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.innerHTML = o;
    const go = e => { const q = el.getBoundingClientRect(), v = lo + ((e.clientX - q.x) / q.width * W - l) / (W - l - rr) * (hi - lo), want = Math.round((v - (mem.isNew ? 0 : s.kwh)) / K.unit); mem.m = Math.max(opt.batteries[0], Math.min(opt.batteries.at(-1), want)); controls(); paint(); };
    el.onclick = go; el.onpointermove = e => { if (e.buttons) go(e); };
  }
  function parts(c, same) {
    if (same) { lit = null; scene.point(null); $('#bom').innerHTML = '<p class="m">Move a slider or press Find the best build, and the parts list appears here.</p>'; return; }
    const { isNew, n, m } = mem, mine = Object.keys(own).length, groups = costGroups(c), before = isNew ? cache.none : cache.now, after = at(curve, size(n, m).kwh).bill; if (!groups.some(g => g.id === lit)) lit = null;
    $('#bom').innerHTML = `<div class="two"><div><h3>${tt('Where the money goes')}</h3><p class="m">Tap a part to see it in the picture and in the list.</p><div class="cost">${groups.map(g => `<button data-g="${g.id}" class="g-${g.id}" style="flex:${g.cost} 1 0" aria-label="${g.name}, ${peso(g.cost)}"></button>`).join('')}</div><div class="key">${groups.map(g => `<button data-g="${g.id}"><i class="g-${g.id}"></i>${g.name} <b>${thousands(g.cost)}</b></button>`).join('')}</div></div>
    <div><h3>${tt('Your monthly bill')}</h3><p class="m">${isNew ? 'Without solar, then with this system.' : 'Today, then with this build.'}</p>${[[isNew ? 'Without solar' : 'Today', before, 'was'], ['With this', after, 'now']].map(([a, b, k]) => `<div class="bill"><span>${a}</span><i class="${k}" style="width:${Math.max(1, b / Math.max(before, after) * 100)}%"></i><b>${peso(b)}</b></div>`).join('')}</div></div>
    <div class="scroll"><table class="bom"><thead><tr><th scope="col">Item</th><th scope="col" class="qc">Quantity</th><th scope="col">Price each</th><th scope="col">Amount</th></tr></thead><tbody>${c.lines.map(l => `<tr data-g="${groupOf(l.id)}"><td>${esc(l.name)}${l.sure ? '' : ` ${tagged('rough guess', 'warn')}`}${l.model ? `<small>${esc(l.model)}</small>` : ''}<small class="qs">${qty(l)}</small></td><td class="qc">${qty(l)}</td><td><input type="number" min="0" inputmode="numeric" data-id="${l.id}" aria-label="Price of ${esc(l.name)}" value="${Math.round(l.each)}"></td><td>${peso(l.likely)}</td></tr>`).join('')}<tr><td>${tt('Spare allowance, 10%')}</td><td class="qc"></td><td></td><td>${peso(c.spare)}</td></tr><tr class="sum"><td><b>Likely total</b></td><td class="qc"></td><td></td><td><b>${peso(c.likely)}</b></td></tr></tbody></table></div>
    <p class="m" style="margin-top:12px">${c.low === c.high ? '' : `Could be ${thousands(c.low)} to ${thousands(c.high)}. `}Type a supplier's price over any line and everything updates. Panel and battery prices are usual prices for that size, not quotes for the brand.</p><div class="bar-row noprint" style="justify-content:flex-start;margin-top:14px"><button class="btn" id="csv">Save list (CSV)</button>${mine ? '<button class="btn" id="reset">Undo my prices</button>' : ''}</div>
    ${!isNew && n ? `<p style="margin-top:16px"><b>${free ? `Goes on ${free === 1 ? 'the free panel input' : 'the free panel inputs'}` : 'Needs a free panel input'}.</b> Panels on one input must be the same model and face one way. They need about ${Math.ceil(n * K.area)} m² of roof.</p>` : ''}${isNew ? `<p style="margin-top:16px"><b>Roof needed:</b> about ${Math.ceil(n * K.area)} m².</p>` : ''}${!isNew && m ? '<p style="margin-top:8px"><b>Ask for the same battery brand and model.</b> Mixed packs do not share the load evenly.</p>' : ''}<p style="margin-top:8px"><b>Before buying:</b> a licensed electrical engineer must confirm panel voltage, wire sizes, breakers, roof strength and the permit.</p>`;
    const point = g => { $('#bom').querySelectorAll('[data-g]').forEach(e => { e.classList.toggle('dim', !!g && e.dataset.g !== g); if (e.tagName === 'BUTTON') e.setAttribute('aria-pressed', e.dataset.g === g); }); scene.point(g); }; point(lit);
    $('#bom').querySelectorAll('button[data-g]').forEach(b => { b.onclick = () => { lit = lit === b.dataset.g ? null : b.dataset.g; point(lit); }; b.onpointerenter = e => { if (e.pointerType === 'mouse') point(b.dataset.g); }; b.onpointerleave = e => { if (e.pointerType === 'mouse') point(lit); }; });
    $('#csv').onclick = () => saveCsv('solar-parts-list.csv', ['Item,Quantity,Unit,Price each (PHP),Amount (PHP),Price source', ...c.lines.map(l => [`"${l.name}${l.model ? ` (${l.model})` : ''}"`, l.qty, l.unit, Math.round(l.each), Math.round(l.likely), own[l.id] != null ? 'your price' : l.sure ? 'market guide' : 'rough guess'].join(',')), `"Spare allowance, 10%",,,,${Math.round(c.spare)},`, `Likely total,,,,${Math.round(c.likely)},`].join('\n'));
    $('#reset')?.addEventListener('click', () => { for (const k in own) delete own[k]; keep(); });
  }
  const keep = () => { localStorage.setItem('part-prices', JSON.stringify(own)); mem.best = null; paint(); };
  const fail = e => { $('#out').innerHTML = `<h2>The sizes could not be worked out</h2><p>${esc(e.message)}</p>`; };
  async function show() { const me = ++run; controls(); $('#out').style.opacity = curves().has(mem.n) ? 1 : .55; try { cache.none ??= await billWithoutSolar(); cache.now ??= (await curveFor(s.kwp, [s.kwh]))[0].bill; const c = await load(mem.n); if (me !== run || !root.isConnected) return; curve = c; $('#out').style.opacity = 1; paint(); } catch (e) { if (me === run && root.isConnected) fail(e); } }
  async function find() {
    const me = ++run, b = $('#find'), isNew = mem.isNew, was = K.key; b.disabled = true; mem.finding = true; $('#msg').textContent = '';
    try { let i = 0; for (const n of opt.panels) { b.textContent = `Checking ${++i} of ${opt.panels.length}`; await load(n); if (!root.isConnected || isNew !== mem.isNew || was !== K.key) return; }
      const budget = mem.budget[isNew] >= CAP ? Infinity : mem.budget[isNew], { best, cheapest } = bestBuild({ isNew, s, curves: curves(), budget, own, inverterKw: s.inverterKw, kit: K, ...opt });
      if (!best) { $('#msg').textContent = `No complete system fits this budget. The smallest costs about ${thousands(cheapest)}.`; return; }
      mem.best = best; mem.n = best.n; mem.m = best.m; if (!best.n && !best.m && !isNew) $('#msg').textContent = 'Nothing in this budget beats what you already have.'; if (me === run) { await show(); if (innerWidth < 820) $('#scene').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    } catch (e) { fail(e); } finally { if (root.isConnected) mem.finding = false; b.disabled = false; b.textContent = 'Find the best build'; }
  }
  // Another model starts with its own market price; typed values keep the price you typed.
  listen(root, (kind, price) => setTimeout(() => { if (!root.isConnected) return; if (price) { delete own[kind]; localStorage.setItem('part-prices', JSON.stringify(own)); } K = kit(); mem.best = null; curve = null; $('#msg').textContent = ''; show(); }), specs);
  $('#md').onclick = e => { const v = e.target.dataset.v; if (v == null || !!v === mem.isNew) return; mem.isNew = !!v; mem.n = mem.isNew ? 12 : 0; mem.m = mem.isNew ? 2 : 0; mem.best = null; curve = null; $('#msg').textContent = ''; show(); };
  $('#bud').oninput = e => { mem.budget[mem.isNew] = +e.target.value; mem.best = null; $('#msg').textContent = ''; controls(); paint(); }; $('#find').onclick = find;
  $('#p').oninput = e => { mem.n = opt.panels[+e.target.value]; show(); }; $('#b').oninput = e => { mem.m = opt.batteries[+e.target.value]; controls(); paint(); };
  $('#bom').onchange = e => { const id = e.target.dataset.id; if (!id) return; const v = e.target.value; if (v === '' || !(+v >= 0)) delete own[id]; else own[id] = +v; keep(); };
  show().then(() => { if (mem.finding && root.isConnected) find(); });      // new weather redraws the page: pick the search up again
  return { resize: () => { scene.resize(); paint(); }, theme: () => scene.theme(), destroy: () => scene.destroy() };
}

import { state, size, setSettings } from '../store.js';
import { render as simulator, tabs } from './simulator.js';
import { showTip, hideTip, esc } from '../charts.js';
import { totals, months } from '../engine/insights.js';
import { tt } from '../help.js';
import { kwh, peso, pct, range } from '../format.js';
const q = { sell: false, scale: 1, shiftKwh: 0, goal: 1000, price: { kwp: 60000, kwh: 12000 } }; let pick = null, grid = null, run = 0;

const axes = s => { const max = s.pvMaxKwp, P = [0, 2, 4, 5.5, 7].map(a => +(s.kwp + a).toFixed(2)).filter(v => v < max - 0.4); P.push(Math.max(max, s.kwp)); return { P: [...new Set(P)], B: [0, 5, 10, 15, 25].map(a => +(s.kwh + a).toFixed(1)) }; };
const cost = c => (c.kwp - state.settings.kwp) * q.price.kwp + (c.kwh - state.settings.kwh) * q.price.kwh;
export function render(root, arg) {
  if (arg !== 'sizes') return simulator(root);
  const s = state.settings, t = totals(state);
  root.innerHTML = `<div class="head"><h1>What would it take to stop paying for electricity?</h1><p>Every option is run through 11 years of real weather with your own daily use. Ranges run from a good case to a cautious one.</p>${tabs('sizes')}</div>
  <div class="c w5 stretch"><h2>${tt('1. Your home')}</h2><div class="f"><span>${tt('Panels now')}</span><b>${s.kwp} kWp</b></div><div class="f"><span>${tt('Battery now')}</span><b>${s.kwh} kWh</b></div><div class="f"><span>${tt('Average use')}</span><b>${kwh(t.load / t.days)} a day</b></div>
   <h2 class="next">${tt('2. Your plans')}</h2><p class="m" id="sl">Can you sell extra power? This is net metering, and your utility must approve it first.</p><div class="seg full" id="sell" role="group" aria-labelledby="sl"><button data-v="0">Not yet</button><button data-v="1">If I get it</button></div>
   <label class="q" id="cr"><span>${tt('Credit for each kWh sold')}<b id="crv"></b></span><input type="range" id="credit" min="3" max="12" step="0.5"></label>
   <label class="q"><span>${tt('Change in your daily use')}<b id="scv"></b></span><input type="range" id="scale" min="-30" max="60" step="5"></label>
   <label class="q"><span>${tt('Move evening use to midday')}<b id="shv"></b></span><input type="range" id="shift" min="0" max="8" step="1"></label>
   <label class="q"><span>${tt('Highest average bill you accept')}<b id="gov"></b></span><input type="range" id="goal" min="0" max="3000" step="100"></label></div>
  <div class="c w7 ans stretch" id="ans" aria-live="polite"></div>
  <div class="c w8 stretch"><h2>${tt('3. Compare every size')}</h2><p class="m">Average monthly bill in the cautious case. Choose a box to see it in detail.</p><div class="scroll" id="mx" style="margin-top:12px"></div></div>
  <div class="c w4 stretch"><h2>${tt('What it costs')}</h2><p class="m">Type the prices from your installer's quote. The starting values are rough and only rank the options.</p><label class="q"><span>${tt('Added panels, per kWp')}</span><input type="number" id="pp" min="0" step="1000" style="width:100%;margin-top:6px"></label><label class="q"><span>${tt('Added battery, per kWh')}</span><input type="number" id="pb" min="0" step="500" style="width:100%;margin-top:6px"></label></div>
  <div class="c w12"><h2>Before you buy</h2><ul class="rows"><li><b>Your inverter accepts up to ${s.pvMaxKwp} kWp of panels</b><small>It can use ${s.pvLimitKw} kW from them, and gives at most ${s.inverterKw} kW to your home. Every size here respects that.</small></li><li><b>Ask if a new battery can run beside your current one</b><small>Brand, age and communication settings must match, and the battery maker must allow it.</small></li><li><b>Have a licensed electrical engineer sign the design</b><small>This tool sizes energy. It does not check wiring, breakers, roof strength or grounding.</small></li></ul></div>`;
  const $ = x => root.querySelector(x), show = () => { $('#sell').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === '1') === q.sell)); $('#cr').hidden = !q.sell; $('#credit').value = s.credit; $('#crv').textContent = `₱${s.credit}`; $('#scale').value = (q.scale - 1) * 100; $('#scv').textContent = q.scale === 1 ? 'no change' : `${q.scale > 1 ? '+' : ''}${Math.round((q.scale - 1) * 100)}%`; $('#shift').value = q.shiftKwh; $('#shv').textContent = q.shiftKwh ? `${q.shiftKwh} kWh a day` : 'none'; $('#goal').value = q.goal; $('#gov').textContent = peso(q.goal); $('#pp').value = q.price.kwp; $('#pb').value = q.price.kwh; };
  const choose = () => { const ok = grid.filter(c => c.cautious.avg <= Math.max(q.goal, 25)).sort((a, b) => cost(a) - cost(b)); return ok[0] ?? null; };
  function answer() {
    const rec = choose(), c = pick ? grid.find(x => x.kwp === pick[0] && x.kwh === pick[1]) : rec ?? [...grid].sort((a, b) => a.cautious.avg - b.cautious.avg || cost(a) - cost(b))[0], now = grid[0];
    const dp = +(c.kwp - s.kwp).toFixed(1), db = +(c.kwh - s.kwh).toFixed(1), save = [now.good.avg - c.good.avg, now.cautious.avg - c.cautious.avg], mean = (save[0] + save[1]) / 2, price = cost(c);
    const m = months(state).filter(x => !x.partial), none = Math.max(now.cautious.avg, (m.length ? m : months(state)).reduce((a, x) => a + x.without, 0) / Math.max(1, m.length || months(state).length)), bill = c.cautious.avg < 25 ? 'About ₱0' : range(c.good.avg, c.cautious.avg, peso, 10);
    $('#ans').innerHTML = `<small>${pick ? 'Your choice' : rec ? 'Lowest-cost size that meets your goal' : 'No size here meets your goal. This is the closest.'}</small><strong class="big">${bill} a month</strong><p>${c.kwp} kWp of panels and ${c.kwh} kWh of battery.</p><div style="margin-top:12px">
      ${[['Add panels', dp ? `${dp} kWp` : 'none'], ['Add battery', db ? `${db} kWh` : 'none'], ['Your own power', range(c.cautious.own * 100, c.good.own * 100, v => `${v}%`)], ...(q.sell ? [['Months at zero', range(c.cautious.zero * 100, c.good.zero * 100, v => `${v} of 100`)]] : []), ['Worst month in 11 years', range(c.good.worst, c.cautious.worst, peso, 50)], ['Saves against today', save[1] < 1 ? 'nothing' : range(...save, peso, 10) + ' a month'], ...(price > 0 ? [['Rough price', peso(price)], ['Pays for itself in', mean > 1 ? `${(price / mean / 12).toFixed(1)} years` : 'never']] : [])].map(([a, b]) => `<div class="f"><span>${tt(a)}</span><b>${b}</b></div>`).join('')}</div>
      <div class="cmp">${[['No solar', none, 'x'], ['Today', now.cautious.avg, 'y'], ['This size', c.cautious.avg, '']].map(([a, v, k]) => `<span>${a}</span><i class="${k}" style="width:${Math.max(0.5, v / none * 100)}%"></i><b>${peso(v)}</b>`).join('')}</div>
      <p class="m" style="margin-top:12px">Average bill, cautious case. ${q.sell ? `Needs approved net metering at ₱${s.credit} per kWh sold.` : 'Without selling, rainy weeks and a small night draw always leave something to pay.'}</p>${pick ? '<button class="btn" id="un" style="margin-top:12px;color:var(--ink)">Show the best match</button>' : ''}`;
    $('#un')?.addEventListener('click', () => { pick = null; paint(); }); return c;
  }
  function paint() {
    const c = answer(), { P, B } = axes(s), hi = Math.max(...grid.map(x => x.cautious.avg)), dark = document.documentElement.dataset.theme === 'dark';
    $('#mx').innerHTML = `<table class="mx"><thead><tr><th scope="col">Panels</th>${B.map(b => `<th scope="col">${b} kWh</th>`).join('')}</tr></thead><tbody>${P.map(p => `<tr><th scope="row">${p} kWp</th>${B.map(b => { const x = grid.find(g => g.kwp === p && g.kwh === b), v = x.cautious.avg, k = Math.round(6 + 44 * (1 - v / hi)), on = x === c; return `<td style="padding:3px"><button data-p="${p}" data-b="${b}" aria-pressed="${on}" style="width:100%;min-width:74px;min-height:46px;border-radius:8px;border:${on ? '3px solid var(--ink)' : '1px solid var(--line)'};font-weight:${on ? 700 : 500};background:color-mix(in srgb,var(--bat) ${k}%,var(--card))">${peso(v)}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
    $('#mx').querySelectorAll('button').forEach(b => { const x = grid.find(g => g.kwp === +b.dataset.p && g.kwh === +b.dataset.b); b.onclick = () => { pick = [x.kwp, x.kwh]; hideTip(); paint(); $(`#mx [data-p="${x.kwp}"][data-b="${x.kwh}"]`).focus({ preventScroll: true }); }; b.onpointermove = e => showTip(`<b>${x.kwp} kWp, ${x.kwh} kWh</b>Bill ${range(x.good.avg, x.cautious.avg, peso, 10)}<br>Own power ${range(x.cautious.own * 100, x.good.own * 100, v => v + '%')}`, e.clientX, e.clientY); b.onpointerleave = hideTip; });
  }
  async function calc() { const me = ++run; $('#ans').style.opacity = .55; try { const { P, B } = axes(s), out = await size(P.flatMap(p => B.map(b => [p, b])), { sell: q.sell, use: { scale: q.scale, shiftKwh: q.shiftKwh } }); if (me !== run || !root.isConnected) return; grid = out; paint(); } catch (e) { $('#ans').innerHTML = `<h2>The sizes could not be worked out</h2><p>${esc(e.message)}</p>`; } $('#ans').style.opacity = 1; }
  let deb; const later = f => { show(); clearTimeout(deb); deb = setTimeout(f, 220); };
  $('#sell').onclick = e => { const v = e.target.dataset.v; if (v == null) return; q.sell = v === '1'; q.goal = q.sell ? 0 : 1000; pick = null; show(); calc(); };
  $('#credit').oninput = e => { $('#crv').textContent = `₱${e.target.value}`; }; $('#credit').onchange = e => { setSettings({ credit: +e.target.value }); };
  $('#scale').oninput = e => { q.scale = 1 + e.target.value / 100; later(calc); }; $('#shift').oninput = e => { q.shiftKwh = +e.target.value; later(calc); }; $('#goal').oninput = e => { q.goal = +e.target.value; pick = null; show(); if (grid) paint(); };
  for (const [id, k] of [['#pp', 'kwp'], ['#pb', 'kwh']]) $(id).onchange = e => { q.price[k] = Math.max(0, +e.target.value || 0); if (grid) paint(); };
  show(); $('#ans').innerHTML = '<h2>Working through 11 years of weather</h2><p class="m">This takes a moment.</p>'; calc();
  return { theme: () => grid && paint() };
}

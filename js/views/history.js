import { state } from '../store.js';
import { stacked, legend, esc } from '../charts.js';
import { months, totals, stringDrift, yearChange } from '../engine/insights.js';
import { tt } from '../help.js';
import { kwh, peso, pct, clock, monthName, shortDate, range } from '../format.js';
const PARTS = [{ k: 'own', n: 'Your own power', c: '--bat' }, { k: 'buy', n: 'Bought from the grid', c: '--grid' }]; const hidden = new Set();

export function checkup(state) {
  const t = totals(state), out = [], s = state.settings, dr = stringDrift(state.tech), yr = yearChange(state), n = state.nights;
  if (yr != null && yr < -0.08) out.push(['warn', 'Check soon', 'Panels', `Output is ${pct(-yr)} lower than in the same weeks last year, after allowing for weather. Dirt or shade is the usual cause.`]);
  else if (dr && Math.abs(dr.change) > 0.08) out.push(['warn', 'Check soon', 'Panels', 'One group of panels has changed against the other. Ask a technician to look for shade, dirt or a loose connector.']);
  else if (dr) out.push(['good', 'Good', 'Panels', `Both groups of panels still match each other, so no single panel looks faulty.${yr == null ? ' A full year of readings is needed to rule out slow loss from dirt.' : ''}`]);
  else if (yr == null) out.push(['info', 'Too early to say', 'Panels', 'Output changes with the season. A full year of readings, or a live connection, is needed to judge the panels.']);
  else out.push(['good', 'Good', 'Panels', 'Output matches the same weeks last year.']);
  const rt = t.discharge / t.charge; if (t.days > 20) out.push(rt < 0.8 ? ['warn', 'Check soon', 'Battery', `It returns ${pct(rt)} of what goes in. A healthy lithium battery returns about 85 to 95%.`] : ['good', 'Good', 'Battery', `It returns about ${pct(rt)} of what you put in.${state.tech?.snapshot?.soh ? ` Health reads ${state.tech.snapshot.soh}%.` : ''}`]);
  if (t.held[1] > 20) out.push(['warn', 'Worth fixing', 'Sun you could not use', `About ${range(t.held[0], t.held[1], v => kwh(v, 0), 10)} was held back because the battery was full. Sold at ₱${s.credit}, that is ${range(t.held[0] * s.credit, t.held[1] * s.credit, peso, 100)}.`]);
  if (n?.empty) out.push(['info', 'Good to know', 'Nights', `The battery ran out on ${n.empty} of ${n.nights} nights, usually around ${clock(n.typical)}.`]);
  const miss = Math.round(state.days.reduce((a, d) => a + 24 - d.n, 0)); if (miss > 24) out.push(['info', 'Good to know', 'Missing data', `${miss} hours have no readings. Totals for those days are too low.`]);
  return out;
}
export function render(root, arg) {
  const ms = months(state), t = totals(state), full = ms.filter(m => !m.partial), worst = [...full].sort((a, b) => b.bill - a.bill)[0], m = ms.find(x => x.m === arg);
  const saved = ms.reduce((a, x) => a + x.without - x.bill, 0), checks = checkup(state), bad = checks.some(c => c[1] === 'Check soon');
  root.innerHTML = `<div class="head"><h1>${bad ? 'Something needs a check.' : 'Your system is healthy.'}${worst ? ` ${monthName(worst.m).split(' ')[0]} cost the most.` : ''}</h1><p>${Math.round(t.days)} days of readings, ${shortDate(t.first)} to ${shortDate(t.last)}.</p></div>
  <div class="c w4 half stat"><small>${tt('Own power')}</small><strong>${pct(t.share)}</strong><small>of all energy used</small></div><div class="c w4 half stat"><small>${tt('Average use')}</small><strong>${kwh(t.load / t.days)}</strong><small>a day</small></div><div class="c w4 stat"><small>${tt('Saved so far')}</small><strong>${peso(saved)}</strong><small>compared with no solar, at current rates</small></div>
  <div class="c w7 stretch"><div class="bar-row"><h2>${m ? monthName(m.m) : tt('Energy each month')}</h2>${m ? '<button class="btn" id="back">All months</button>' : ''}</div><p class="m">In kWh. ${m ? 'Choose a day to replay it.' : 'Peso labels are estimated grid bills. Choose a month to see its days.'}</p><div class="key" id="key"></div><svg class="ch" id="c"></svg></div>
  <div class="c w5 stretch"><h2>${tt('Checkup')}</h2><ul class="rows">${checks.map(([k, a, b, c]) => `<li><span class="tag ${k}">${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></li>`).join('')}</ul></div>`;
  const rows = m ? state.days.filter(d => d.d.startsWith(m.m)).map(d => ({ ...d, own: d.load - d.buy })) : ms, svg = root.querySelector('#c');
  const draw = () => stacked(svg, { rows, parts: PARTS, hidden, height: 300, every: m ? 5 : 1, label: i => m ? String(+rows[i].d.slice(8)) : new Date(rows[i].m + '-15').toLocaleDateString('en', { month: 'short' }),
    top: m ? null : i => rows[i].bill >= 1000 ? `₱${(rows[i].bill / 1000).toFixed(1)}k` : peso(rows[i].bill), onPick: i => { location.hash = m ? `#/live/${rows[i].d}` : `#/history/${rows[i].m}`; },
    tip: i => { const r = rows[i]; return `<b>${m ? shortDate(r.d) : monthName(r.m)}${r.partial ? ' (part of the month)' : ''}</b>Used ${kwh(r.load)}<br>Own power ${kwh(r.own)}<br>Bought ${kwh(r.buy)}<br>Solar made ${kwh(r.pv)}`; } });
  legend(root.querySelector('#key'), svg, PARTS, hidden, draw); draw(); root.querySelector('#back')?.addEventListener('click', () => { location.hash = '#/history'; });
  return { resize: draw };
}

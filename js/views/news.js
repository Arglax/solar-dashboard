import { esc } from '../charts.js';
const CAT = { rebate: 'Prices', price: 'Prices', trade: 'Prices', rates: 'Philippine rates and rules', rules: 'Philippine rates and rules', safety: 'Safety', home: 'Home solar' }; let cat = 'All', data = null;
const REMOTE = 'https://raw.githubusercontent.com/Arglax/solar-dashboard/news/news.json';
async function load() {
  const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const got = (await Promise.allSettled([get('data/news.json'), get(REMOTE)])).filter(x => x.status === 'fulfilled').map(x => x.value);
  if (!got.length) throw new Error('offline'); return got.sort((a, b) => b.updated.localeCompare(a.updated))[0];
}
const day = d => new Date(d).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' }), safe = u => /^https:\/\//.test(u) ? esc(u) : '#';
export function render(root) {
  root.innerHTML = '<div class="head"><h1>News that affects your system</h1><p id="up">Only stories about prices, rules, safety and home solar.</p></div><div id="body" style="display:contents"></div>';
  const body = root.querySelector('#body');
  const paint = () => {
    const key = data.key ?? [], cats = ['All', ...new Set(data.items.map(i => CAT[i.topic]))]; if (!cats.includes(cat)) cat = 'All'; const list = data.items.filter(i => cat === 'All' || CAT[i.topic] === cat);
    root.querySelector('#up').textContent = `Only stories about prices, rules, safety and home solar. Updated ${day(data.updated)}.`;
    body.innerHTML = key.map(k => `<div class="c w12" style="background:var(--tint)"><span class="tag warn">${esc(k.tag)}</span><h2 style="margin-top:8px">${esc(k.title)}</h2><p>${esc(k.text)}</p><small>${k.links.map(l => `<a href="${safe(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.name)}</a>`).join(', ')}</small></div>`).join('')
      + `<div class="c w12 bar-row" style="padding:10px"><div class="key" style="margin:0" role="group" aria-label="Topics">${cats.map(c => `<button data-c="${esc(c)}" aria-pressed="${c === cat}" style="${c === cat ? 'background:var(--ink);color:var(--bg);opacity:1' : 'opacity:1'}">${esc(c)}</button>`).join('')}</div></div>`
      + `<div class="news">${list.map(n => `<a class="c" href="${safe(n.url)}" target="_blank" rel="noopener noreferrer"><span class="tag">${esc(CAT[n.topic])}</span><h2>${esc(n.title)}</h2><p>${esc(n.why)}</p><small>${esc(n.source)}, ${day(n.date)}</small></a>`).join('')}</div>`;
    body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; paint(); body.querySelector(`[data-c="${CSS.escape(cat)}"]`)?.focus(); });
  };
  (data ? Promise.resolve(data) : load()).then(d => { data = d; if (root.isConnected) paint(); }).catch(() => { body.innerHTML = '<div class="c empty"><h2>News could not be loaded</h2><p>Check your internet connection, then open this tab again.</p></div>'; });
}

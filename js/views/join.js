// Shown after a family link opens: confirms it worked, then helps put the dashboard on the phone.
import { state } from '../store.js';
import { esc } from '../charts.js';
import { WHY, link } from '../family.js';
import { tokenOf } from '../engine/sealed.js';
import { isIOS, isAndroid, installed, canAsk, onCanAsk, askInstall } from '../install.js';
export function render(root) {
  const f = link(), ok = state.source === 'family' && !state.joinError;
  const steps = isIOS ? '<h2>Put it on your home screen</h2><ol class="steps"><li>Tap the <b>Share</b> button in Safari.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>From now on, open <b>Solar home</b> from its icon.</li></ol><p class="m">Do this from this page. The icon remembers your home.</p>'
    : `<h2>Put it on your home screen</h2><p id="how">In your browser's menu, choose <b>Install app</b> or <b>Add to Home screen</b>.</p><button class="btn p" id="add" hidden style="margin-top:12px">Install Solar home</button>`;
  root.innerHTML = `<div class="head"><h1>${ok ? 'You are connected to the home' : 'This home could not be opened'}</h1><p>${ok ? 'You can look at everything. Nothing you do here changes the inverter.' : esc(WHY[state.joinError] ?? WHY.locked)}</p></div>
  ${ok ? `${installed ? '' : `<div class="c w7">${steps}</div>`}<div class="c ${installed ? 'w12' : 'w5'}"><h2>${installed ? 'Ready' : 'Or look now'}</h2><p>Readings go back to ${new Date(state.hours[0].t.slice(0, 10) + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.</p><p style="margin-top:14px"><a class="btn link" href="#/live">Open the dashboard</a></p>
  ${isAndroid && !installed && f ? `<p class="m" style="margin-top:16px">Prefer an app file? <a href="https://github.com/Arglax/solar-dashboard/releases/latest" target="_blank" rel="noopener noreferrer">Get the Android app</a>, then <a href="solarhome://join/${esc(tokenOf(f))}">open this link in it</a>.</p>` : ''}</div>` : `<div class="c">${state.joinError === 'offline' ? '<button class="btn p" id="again">Try again</button>' : '<a class="btn link" href="#/live">Open the dashboard without it</a>'}</div>`}`;
  const b = root.querySelector('#add'), show = () => { if (b?.isConnected && canAsk()) { b.hidden = false; root.querySelector('#how').hidden = true; } }; show(); onCanAsk(show);
  b?.addEventListener('click', async () => { if (await askInstall()) b.textContent = 'Installed'; b.disabled = true; });
  root.querySelector('#again')?.addEventListener('click', () => location.reload());
}

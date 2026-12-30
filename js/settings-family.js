// The family part of Settings: turning sharing on at home, or opening a shared home on a phone.
import { state } from './store.js';
import { esc } from './charts.js';
import { qrSvg } from './qr.js';
import { link, join, leave } from './family.js';
import { installed, isIOS } from './install.js';
const when = ms => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const post = p => fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.json());

export async function familySettings(box) {
  if (state.collector) return host(box);
  if (state.source === 'family' || link()) {
    box.innerHTML = `<p>This ${installed ? 'app' : 'browser'} shows a shared home.${state.familyAt ? ` Readings last checked ${when(state.familyAt)}.` : ''}</p><button class="btn" type="button" id="leave" style="margin-top:10px">Disconnect this ${isIOS || installed ? 'phone' : 'device'}</button>`;
    box.querySelector('#leave').onclick = () => { if (confirm('Disconnect? You will need the family link to open this home again.')) { leave(); history.replaceState(null, '', '#/live'); location.reload(); } };
    return;
  }
  box.innerHTML = '<p class="m">Did someone at home send you a family link? Paste it here.</p><input type="text" id="fl" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Family link" style="width:100%;margin:10px 0"><button class="btn p" type="button" id="fj">Open the home</button><p id="fe" role="status" style="margin-top:8px"></p>';
  box.querySelector('#fj').onclick = () => { if (!join(box.querySelector('#fl').value)) { box.querySelector('#fe').textContent = 'That link is not complete. Copy the whole link and try again.'; return; } history.replaceState(null, '', '#/live'); location.reload(); };
}
async function host(box) {
  let s; try { s = await (await fetch('api/share')).json(); } catch { box.innerHTML = '<p>The collector is not answering.</p>'; return; } draw(box, s);
}
function draw(box, s) {
  box.innerHTML = s.on ? `<p>Scan this with a phone's camera, or send the link. It works on iPhone and Android, anywhere.</p>${qrSvg(s.link, 'QR code of the family link')}<div class="bar-row" style="justify-content:flex-start"><button class="btn p" type="button" id="copy">Copy link</button><button class="btn" type="button" id="off">Stop sharing</button></div>
    <p class="m" style="margin-top:10px">Anyone with this link can see your readings, so send it only to family. ${s.sentAt ? `Last sent ${when(s.sentAt)}.` : ''} New readings are sent while this computer is on.</p>`
    : `<p>Let your family open this dashboard on their phones.</p><p class="m" style="margin-top:6px">Your readings, system details and settings are locked on this computer, then kept as an unlisted file in your GitHub account. Only the family link can unlock them. It is off until you press the button.</p><button class="btn p" type="button" id="on" style="margin-top:12px">Share with family</button>`;
  box.insertAdjacentHTML('beforeend', `<p id="fs" role="status" style="margin-top:8px">${esc(s.error ?? '')}</p>`);
  const run = async (b, p) => { b.disabled = true; box.querySelector('#fs').textContent = 'Working.'; try { draw(box, await post(p)); } catch { box.querySelector('#fs').textContent = 'The collector is not answering.'; b.disabled = false; } };
  box.querySelector('#on')?.addEventListener('click', e => run(e.target, 'api/share/on'));
  box.querySelector('#off')?.addEventListener('click', e => { if (confirm('Stop sharing? The shared file is deleted, and every phone with this link stops getting new readings. Phones keep what they already loaded.')) run(e.target, 'api/share/off'); });
  box.querySelector('#copy')?.addEventListener('click', async e => { try { await navigator.clipboard.writeText(s.link); e.target.textContent = 'Copied'; } catch { box.querySelector('#fs').textContent = s.link; } });
}

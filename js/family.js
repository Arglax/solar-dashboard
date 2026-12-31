// Opens the home that a family member shared. The key stays on this phone.
import { open, parseLink } from './engine/sealed.js';
const RAW = 'https://gist.githubusercontent.com';
const STALE = 40 * 60e3;                 // a "now" reading older than this is not shown as now

export const link = () => { try { return JSON.parse(localStorage.getItem('family')); } catch { return null; } };
export const join = text => { const f = parseLink(text); if (f) localStorage.setItem('family', JSON.stringify(f)); return f; };
export const leave = () => localStorage.removeItem('family');

async function get(f, name) {
  const r = await fetch(`${RAW}/${f.owner}/${f.id}/raw/${name}.txt`, { cache: 'no-cache', signal: AbortSignal.timeout(20000) });
  if (r.status === 404) return null; if (!r.ok) throw new Error('offline');
  try { return await open(name, await r.text(), f.key); } catch { throw new Error('locked'); }
}
export async function readHome(f) {
  const j = await get(f, 'home'); if (!j) throw new Error('off');
  return { settings: j.settings, tech: j.tech, hours: j.hours.map(([t, pv, load, buy, sell, soc, n]) => ({ t, pv, load, buy, sell, soc, ...(n == null ? {} : { n }) })) };
}
export async function readNow(f) { const j = await get(f, 'now'); return j?.live?.ok && Date.now() - j.sentAt < STALE ? { ...j.live, shared: true } : null; }
export const WHY = {
  off: 'Sharing was turned off at home, or this link is old. Ask for a new link.',
  locked: 'This link does not open the home. Copy the whole link and try again.',
  offline: 'The newest readings could not be reached. Check your internet, then try again.',
};

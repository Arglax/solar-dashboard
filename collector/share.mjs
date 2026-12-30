// Family sharing: keeps two locked files in one unlisted GitHub gist. Off until the owner turns it on.
//   home  the hourly history, sent when it changes, at most once an hour
//   now   the latest reading, at most every 10 minutes
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { seal, newKey, tokenOf } from '../js/engine/sealed.js';

const HOUR = 3600e3, TEN = 600e3;
// The GitHub command line tool holds the sign-in, so this program never sees a token.
export const gh = (method, path, body) => new Promise((ok, no) => {
  const p = execFile('gh', ['api', '--method', method, path, ...(body ? ['--input', '-'] : [])], { maxBuffer: 3e7, timeout: 60000, windowsHide: true }, (e, out, err) => {
    if (e) return no(Object.assign(new Error(e.code === 'ENOENT' ? 'The GitHub command line tool (gh) is not installed.' : /HTTP 404/.test(err) ? 'The shared file is gone from GitHub.' : 'GitHub could not be reached or refused the change.'), { gone: /HTTP 404/.test(err) }));
    try { ok(out ? JSON.parse(out) : null); } catch { no(new Error('GitHub sent an answer that could not be read.')); }
  });
  if (body) p.stdin.end(JSON.stringify(body));
});

export function createShare({ cfg, saveCfg, home, live, site = 'https://arglax.github.io/solar-dashboard/', api = gh, now = Date.now }) {
  let error = null, busy = Promise.resolve(); const locked = f => (busy = busy.then(f, f));
  const hash = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  // Network addresses stay at home. Hours are packed as rows to keep the file small.
  const pack = h => ({ v: 1, settings: h.settings ?? {}, tech: h.tech ?? null, hours: h.hours.map(x => [x.t, x.pv, x.load, x.buy, x.sell, x.soc ?? null, x.n ?? null]) });
  async function files(force) {
    const s = cfg.share, out = {}, at = now(), l = live();
    if (force || at - (s.homeAt ?? 0) >= HOUR) { const p = pack(await home()), id = hash(p); if (force || id !== s.homeHash) out.home = [p, () => { s.homeAt = at; s.homeHash = id; }]; }
    if (l?.ok && (force || at - (s.nowAt ?? 0) >= TEN)) out.now = [{ v: 1, sentAt: at, live: l }, () => { s.nowAt = at; }];
    return out;
  }
  const sealAll = async (set, key) => Object.fromEntries(await Promise.all(Object.entries(set).map(async ([n, [v]]) => [n + '.txt', { content: await seal(n, v, key) }])));
  const status = () => cfg.share ? { on: true, link: `${site}#/join/${tokenOf(cfg.share)}`, sentAt: Math.max(cfg.share.homeAt ?? 0, cfg.share.nowAt ?? 0) || null, error } : { on: false, error };

  const push = force => locked(async () => {
    if (!cfg.share) return false;
    try { const set = await files(force); if (!Object.keys(set).length) return false;
      await api('PATCH', `/gists/${cfg.share.id}`, { files: await sealAll(set, cfg.share.key) }); Object.values(set).forEach(([, done]) => done()); await saveCfg(); error = null; return true;
    } catch (e) { error = e.message; return false; }
  });
  const on = () => locked(async () => {
    if (cfg.share) return status();
    const share = { key: newKey() }; cfg.share = share;
    try { const set = await files(true), g = await api('POST', '/gists', { description: 'Locked file', public: false, files: await sealAll(set, share.key) }); Object.assign(share, { id: g.id, owner: g.owner.login }); Object.values(set).forEach(([, done]) => done()); await saveCfg(); error = null; }
    catch (e) { delete cfg.share; error = e.message; }
    return status();
  });
  const off = () => locked(async () => {
    if (!cfg.share) return status();
    try { await api('DELETE', `/gists/${cfg.share.id}`); } catch (e) { if (!e.gone) { error = e.message; return status(); } }
    delete cfg.share; await saveCfg(); error = null; return status();
  });
  return { status, on, off, push };
}

// What kind of phone this is, and how to put the dashboard on its home screen.
const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);
export const inApp = !!window.SolarApp;                                   // the Android app
export const installed = inApp || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let ask = null; const waiting = new Set();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; waiting.forEach(f => f()); });
export const canAsk = () => !!ask; export const onCanAsk = f => waiting.add(f);
export async function askInstall() { const e = ask; ask = null; await e?.prompt(); return (await e?.userChoice)?.outcome === 'accepted'; }

export function setup(offline) {
  // iPhones keep a home screen app's storage apart from Safari. Without a manifest the icon opens the exact page it was
  // added from, so an icon added from a family link carries that link with it.
  if (!isIOS && !inApp) document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'manifest.webmanifest' }));
  if (offline && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
export function saveCsv(name, text) {
  if (inApp) return SolarApp.save(name, text);
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

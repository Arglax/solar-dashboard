// Locks the home's data so only a phone holding the family link can read it (gzip, then AES-256-GCM).
// Used by the home collector in Node and by the page in the browser.
const HEAD = 'SH1.';
const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const urlSafe = s => s.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const load = key => crypto.subtle.importKey('raw', fromB64(key.replaceAll('-', '+').replaceAll('_', '/') + '='), 'AES-GCM', false, ['encrypt', 'decrypt']);
// The file's name is part of the lock, so one file cannot be passed off as the other.
const how = (iv, name) => ({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('solar-home/' + name) });

export const newKey = () => urlSafe(toB64(crypto.getRandomValues(new Uint8Array(32))));
export async function seal(name, value, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), plain = await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('gzip'));
  const body = new Uint8Array(await crypto.subtle.encrypt(how(iv, name), await load(key), plain)), out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
  return HEAD + toB64(out);
}
export async function open(name, text, key) {
  if (!text.startsWith(HEAD)) throw new Error('This is not a Solar home file.');
  const all = fromB64(text.slice(HEAD.length).trim());
  const plain = await crypto.subtle.decrypt(how(all.subarray(0, 12), name), await load(key), all.subarray(12));
  return JSON.parse(new TextDecoder().decode(await through(plain, new DecompressionStream('gzip'))));
}

// Family link: <site>#/join/<GitHub name>.<file id>.<key>. Browsers never send the part after # to a server.
const TOKEN = /(?:^|\/join\/)([A-Za-z0-9-]{1,39})\.([0-9a-f]{20,40})\.([A-Za-z0-9_-]{43})$/;
export const parseLink = text => { const m = TOKEN.exec(String(text ?? '').trim()); return m && { owner: m[1], id: m[2], key: m[3] }; };
export const tokenOf = f => `${f.owner}.${f.id}.${f.key}`;

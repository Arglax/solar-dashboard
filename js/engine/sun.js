// Panel output per kWp from sun, air temperature and wind. Panel temperature uses the Faiman model (IEC 61853-2 form).
export function perKwp(irradiance, airC, windMs) {
  const cell = airC + irradiance / (25 + 6.84 * windMs * 0.6);
  return Math.max(0, irradiance / 1000 * (1 - 0.0035 * (cell - 25)));
}
// Weather services give the average of the hour that just ended, so 09:00 describes 08:00 to 09:00.
export function fromOpenMeteo(h) {
  const times = [], p = [];
  h.time.forEach((t, i) => {
    const g = h.shortwave_radiation[i], a = h.temperature_2m[i], w = h.wind_speed_10m[i];
    if (g == null || a == null || w == null) return;
    times.push(new Date(Date.parse(t + ':00Z') - 36e5).toISOString().slice(0, 16).replace('T', ' '));
    p.push(perKwp(g, a, w));
  });
  return { times, p };
}
export function unpack({ start, scale, data }) {
  const raw = atob(data), t0 = Date.parse(start + 'T00:00:00Z'), times = Array(raw.length), p = new Float64Array(raw.length);
  for (let i = 0; i < raw.length; i++) { times[i] = new Date(t0 + i * 36e5).toISOString().slice(0, 16).replace('T', ' '); p[i] = raw.charCodeAt(i) * scale; }
  return { times, p };
}

// Sunrise and sunset in local clock hours (NOAA's short equations, good to about two minutes). Defaults to Metro Manila.
export function sunTimes(date, { lat = 14.6, lon = 121, zone = 8 } = {}) {
  const [y, m, d] = date.split('-').map(Number), n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5), g = 2 * Math.PI / 365 * n, r = Math.PI / 180;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)), dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const half = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dec)) - Math.tan(lat * r) * Math.tan(dec)) / r / 15, noon = 12 + zone - lon / 15 - eq / 60; return { rise: noon - half, set: noon + half };
}
// Moon phase at 10 PM Manila time: 0 new, 0.5 full. Uses the average month, so it can be off by about half a day.
export function moonPhase(date) {
  const days = (Date.parse(date + 'T14:00:00Z') - Date.UTC(2000, 0, 6, 18, 14)) / 864e5, phase = ((days / 29.530588853) % 1 + 1) % 1, lit = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return { phase, lit, name: ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'][Math.round(phase * 8) % 8] };
}

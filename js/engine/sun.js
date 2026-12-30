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

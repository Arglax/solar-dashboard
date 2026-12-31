// The panel and battery you are thinking of buying: datasheet values, your own edits, and whether they suit the inverter.
// Prices are Philippine market guides for the size (December 2026), not quotes for the brand. guide: false = rough guess.

export const PANELS = [
  { id: 'cs660', name: 'Canadian Solar CS7N-660MS', w: 660, voc: 45.4, imp: 17.24, tc: 0.26, length: 2384, width: 1303, kg: 34.4, note: '12-year product and 25-year power warranty', guide: true, src: 'https://csisolar.co.jp/wp-content/themes/canadian_solar/pdf/CS7N-655-660MS.pdf' },
  { id: 'jk620', name: 'Jinko Tiger Neo JKM620N', w: 620, voc: 49.08, imp: 15.22, tc: 0.25, length: 2382, width: 1134, kg: 32.4, note: '12-year product and 30-year power warranty', guide: true, src: 'https://jinkosolar.us/wp-content/uploads/2025/09/30mm-EAGLE-G7B-JKM615-640N-66HL4M-BDV-F1-US.pdf' },
  { id: 'ts700', name: 'Trina Vertex N NEG21C.20', w: 700, voc: 48.6, imp: 17.29, tc: 0.24, length: 2384, width: 1303, kg: 38.3, note: '12-year product and 30-year power warranty', guide: true, src: 'https://www-cdn.trinasolar.com/wwwstorage/sites/17/DT-M-0085-NA-EN_NA_Datasheet_210_NEG21C.20_EN_2026A.pdf' },
];
export const BATTERIES = [
  { id: 'dy5', name: 'Deye SE-G5.1 Pro-B', v: 51.2, ah: 100, dod: 90, amps: 100, cycles: 6000, years: 10, kg: 45, price: [35000, 45000, 55000], guide: true, note: 'Warranty is 5 or 10 years, depending on where it is installed', src: 'https://deye.com/product/se-g5-1-pro-b/' },
  { id: 'py48', name: 'Pylontech US5000', v: 48, ah: 100, dod: 95, amps: 100, cycles: 6000, years: 10, kg: 38, note: 'The maker advises 50 A for daily use, 100 A at most', src: 'https://portal.segen.co.uk/reseller/docs/US5000%20spec.pdf' },
  { id: 'dy16', name: 'Deye SE-F16', v: 51.2, ah: 314, dod: 90, amps: 160, cycles: 6000, years: 10, kg: 109, price: [110000, 120000, 160000], note: 'Warranty is 5 or 10 years, depending on where it is installed', src: 'https://deye.com/product/se-f16/' },
];
// key, label, unit, lowest, highest, step
export const PANEL_FIELDS = [['w', 'Panel power', 'W', 100, 1000, 5], ['length', 'Length', 'mm', 500, 3000, 1], ['width', 'Width', 'mm', 300, 2000, 1], ['kg', 'Panel weight', 'kg', 3, 80, 0.1], ['voc', 'Open-circuit voltage', 'V', 10, 120, 0.01], ['imp', 'Working current', 'A', 1, 40, 0.01], ['tc', 'Voltage rise in the cold', '%/°C', 0.1, 0.6, 0.01]];
export const BATTERY_FIELDS = [['v', 'Voltage', 'V', 24, 60, 0.1], ['ah', 'Capacity', 'Ah', 40, 1000, 1], ['dod', 'Safe depth of use', '%', 50, 100, 1], ['amps', 'Highest current', 'A', 10, 400, 1], ['cycles', 'Cycle life', 'cycles', 500, 20000, 100], ['years', 'Warranty', 'years', 1, 25, 1], ['kg', 'Battery weight', 'kg', 5, 400, 0.1]];
const PER_WATT = [5500 / 660, 8000 / 660, 9500 / 660], PER_KWH = [35000 / 5.12, 45000 / 5.12, 55000 / 5.12], round = v => Math.round(v / 50) * 50;

/** One product: a model from the list, with any values typed over it. Values out of range are ignored. */
export function product(list, fields, saved = {}) {
  const base = list.find(p => p.id === saved.id) ?? list[0], edits = {};
  for (const [k, , , lo, hi] of fields) { const v = saved.edits?.[k]; if (typeof v === 'number' && v >= lo && v <= hi && v !== base[k]) edits[k] = v; }
  const edited = Object.keys(edits).length > 0;
  return { ...base, ...edits, base, edits, edited };
}
/** Everything the simulator needs to know about one panel and one battery. */
export function kitOf(panel = product(PANELS, PANEL_FIELDS), battery = product(BATTERIES, BATTERY_FIELDS)) {
  const unit = +(battery.v * battery.ah / 1000).toFixed(2), same = battery.ah === battery.base.ah && battery.v === battery.base.v, good = battery.years;
  return { panel, battery, panelKw: panel.w / 1000, unit, area: panel.length * panel.width / 1e6, efficiency: panel.w * 1e5 / (panel.length * panel.width), packKw: battery.v * battery.amps / 1000,
    good, near: Math.max(good, Math.min(15, Math.round(battery.cycles / 365))),      // warranty, then the life its cycles allow
    panelPrice: PER_WATT.map(p => round(p * panel.w)), batteryPrice: same && battery.base.price || PER_KWH.map(p => round(p * unit)), panelGuide: !!panel.guide, batteryGuide: same && !!battery.guide,
    key: [panel.w, unit, battery.v * battery.amps].join('/') };
}
const COLD = 15, STRING = 8;                                     // coldest morning to plan for in the lowlands, °C; most panels advised on one input
export const coldVolts = panel => panel.voc * (1 + panel.tc / 100 * (25 - COLD));
export const perInput = (kit, s) => Math.max(1, Math.min(STRING, Math.floor(s.inputVolts / coldVolts(kit.panel))));

/** Plain checks against the inverter. Each is [ok, title, detail]. */
export function panelChecks(kit, s, n) {
  const most = perInput(kit, s), row = n ? Math.ceil(n / Math.ceil(n / most)) : most, volts = Math.round(row * coldVolts(kit.panel)), amps = kit.panel.imp;
  return [volts <= s.inputVolts ? [true, 'Voltage fits', `${row} in a row reach ${volts} V on a cold morning. Your inverter allows ${s.inputVolts} V.`] : [false, 'Voltage too high', `Even ${row} in a row reach ${volts} V. Your inverter allows ${s.inputVolts} V.`],
    amps <= s.inputAmps ? [true, 'Current fits', `${amps} A per row. Each input takes ${s.inputAmps} A.`] : [false, 'Current is above the input', `${amps} A per row, but each input takes ${s.inputAmps} A. The rest is lost at noon.`]];
}
export function batteryChecks(kit, s, m, isNew) {
  const reserve = Math.round(s.minSoc * 100), need = 100 - kit.battery.dod, power = kit.packKw * Math.max(1, m), low = kit.battery.v < 44 || kit.battery.v > 58;
  return [low ? [false, 'Check the voltage', `Most home hybrid inverters take 48 to 51.2 V batteries. This one is ${kit.battery.v} V.`] : [true, 'Voltage is the usual kind', `${kit.battery.v} V suits inverters made for 48 V batteries. Confirm it is on your inverter's approved list.`],
    reserve >= need ? [true, 'Reserve is safe', `You keep ${reserve}% in the battery. This model needs at least ${need}%.`] : [false, 'Raise your reserve', `You keep ${reserve}%, but this model needs at least ${need}%. Change it in Settings.`],
    ...(isNew ? [power >= s.batteryKw - 0.05 ? [true, 'Strong enough', `Together they give up to ${power.toFixed(1)} kW. The inverter asks for ${s.batteryKw} kW at most.`] : [false, 'Limits your power', `Together they give ${power.toFixed(1)} kW, less than the ${s.batteryKw} kW your inverter can use. The simulator counts this.`]] : m ? [[false, 'Match your current battery', 'Never wire 48 V and 51.2 V packs together. The same brand and model is safest.']] : [])];
}

// Hour-by-hour energy balance of panels, battery, house and grid.
// Every step obeys: pv + buy + discharge = load + charge + sell + wasted.

/**
 * pv, load: average power per step in kW (AC side). stepH: step length in hours.
 * bat: { kwh, minSoc, etaC, etaD, maxChargeKw, maxDischargeKw }, SOC as a fraction 0..1.
 * leak: share of the battery-served demand that still comes from the grid (measured on real systems).
 * exportLimitKw: 0 = zero export, Infinity = no limit.
 */
export function simulate({ pv, load, stepH = 1, bat, leak = 0, exportLimitKw = 0, inverterKw = Infinity, soc0 = null, trace = false }) {
  if (pv.length !== load.length) throw new Error('pv and load must have the same length');
  const { kwh, minSoc, etaC, etaD, maxChargeKw, maxDischargeKw } = bat;
  if (!(kwh >= 0 && minSoc >= 0 && minSoc < 1 && etaC > 0 && etaC <= 1 && etaD > 0 && etaD <= 1)) throw new Error('battery settings are out of range');
  const floor = kwh * minSoc;
  let e = kwh * (soc0 ?? minSoc);
  const start = e;
  const sum = { pv: 0, load: 0, buy: 0, sell: 0, charge: 0, discharge: 0, wasted: 0, lost: 0, direct: 0 };
  const buySeries = new Float64Array(pv.length), sellSeries = new Float64Array(pv.length);
  const socSeries = trace ? new Float64Array(pv.length) : null;
  for (let i = 0; i < pv.length; i++) {
    const p = pv[i], l = load[i];
    const direct = Math.min(p, l, inverterKw);
    let charge = 0, discharge = 0, sell = 0, wasted = 0, buy = 0;
    const surplus = p - direct;
    if (surplus > 0) {
      charge = Math.min(surplus, maxChargeKw, Math.max(0, kwh - e) / (etaC * stepH));
      sell = Math.max(0, Math.min(surplus - charge, exportLimitKw, inverterKw - direct));
      wasted = surplus - charge - sell;
    }
    const need = l - direct;
    if (need > 0) {
      const room = Math.max(0, inverterKw - direct);
      discharge = charge > 0 ? 0 : Math.min(need * (1 - leak), maxDischargeKw, room, Math.max(0, e - floor) * etaD / stepH);
      buy = need - discharge;
    }
    e += (charge * etaC - discharge / etaD) * stepH;
    sum.lost += (charge * (1 - etaC) + discharge * (1 / etaD - 1)) * stepH;
    sum.pv += p * stepH; sum.load += l * stepH; sum.buy += buy * stepH; sum.sell += sell * stepH;
    sum.charge += charge * stepH; sum.discharge += discharge * stepH; sum.wasted += wasted * stepH; sum.direct += direct * stepH;
    buySeries[i] = buy * stepH; sellSeries[i] = sell * stepH;
    if (trace) socSeries[i] = kwh ? e / kwh : 0;
  }
  return { ...sum, stored: e - start, selfPowered: sum.load ? 1 - sum.buy / sum.load : 1,
    cycles: kwh ? sum.discharge / etaD / kwh : 0, buySeries, sellSeries, socSeries };
}

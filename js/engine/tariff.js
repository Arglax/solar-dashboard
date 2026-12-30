// Meralco residential bill, December 2026 table (non-lifeline). VAT and all pass-through charges included.
// Source: meralco.com.ph/uploads/documents/12-2026-Residential-Bills.pdf
// The bill is a straight line between the table's points, so interpolation reproduces it.
// Prices change every month: the user's own bill always wins (see scaleToOwnBill).
export const MERALCO_2026_12 = {
  id: 'meralco-2026-12', name: 'Meralco, December 2026',
  points: [[50, 798.94], [70, 1108.15], [100, 1571.96], [200, 3118.05], [300, 4769.70], [400, 6483.81],
    [500, 8387.61], [600, 10059.96], [700, 11737.29], [800, 13419.63], [900, 15101.98], [1000, 16784.32], [1500, 25246.05]],
  exportCredit: 10.5679,
};

export function monthlyBill(kwh, tariff = MERALCO_2026_12, scale = 1) {
  if (!(kwh >= 0)) throw new Error('kWh must be zero or more');
  const p = tariff.points;
  let i = p.findIndex(([k]) => kwh <= k);
  if (i < 0) i = p.length - 1;
  if (i === 0) i = 1;
  const [k0, b0] = p[i - 1], [k1, b1] = p[i];
  return scale * (b0 + (kwh - k0) * (b1 - b0) / (k1 - k0));
}

export const scaleToOwnBill = (kwh, pesos, tariff = MERALCO_2026_12) => pesos / monthlyBill(kwh, tariff);

// Net metering is settled in pesos. Credit carries to the next month and the bill never drops below zero.
export function billsWithCredit(months, { tariff = MERALCO_2026_12, scale = 1, netMetering = false } = {}) {
  let bank = 0;
  return months.map(({ buy, sell }) => {
    const gross = monthlyBill(buy, tariff, scale);
    if (!netMetering) return { gross, pay: gross, bank: 0 };
    bank += sell * tariff.exportCredit;
    const used = Math.min(bank, gross);
    bank -= used;
    return { gross, pay: gross - used, bank };
  });
}

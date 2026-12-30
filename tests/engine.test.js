import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../js/engine/simulate.js';
import { readReport, summarizePower } from '../js/engine/ingest.js';
import { monthlyBill, billsWithCredit, MERALCO_2026_12 as M } from '../js/engine/tariff.js';

const bat = { kwh: 10, minSoc: 0.2, etaC: 0.95, etaD: 0.95, maxChargeKw: 5, maxDischargeKw: 5 };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('hand-worked day: 8 kWh surplus, then night', () => {
  // 4 h of 3 kW sun with 1 kW load, then 10 h of 1 kW load.
  const pv = [3, 3, 3, 3, ...Array(10).fill(0)], load = Array(14).fill(1);
  const r = simulate({ pv, load, bat });
  // Surplus 8 kWh, storing 7.6. Usable 7.6 * 0.95 = 7.22. Night need 10. Bought 2.78.
  near(r.charge, 8); near(r.discharge, 7.22); near(r.buy, 2.78); near(r.wasted, 0);
});
test('full battery wastes the rest under zero export, sells it otherwise', () => {
  const pv = Array(5).fill(4), load = Array(5).fill(0);
  const a = simulate({ pv, load, bat }), b = simulate({ pv, load, bat, exportLimitKw: Infinity });
  near(a.charge, 8 / 0.95); near(a.wasted, 20 - 8 / 0.95); near(b.sell, a.wasted); near(b.wasted, 0);
});
test('grid leak is bought even with a full battery', () => {
  near(simulate({ pv: [0, 0], load: [1, 1], bat, leak: 0.07, soc0: 1 }).buy, 0.14);
});
test('no battery', () => near(simulate({ pv: [2, 0], load: [1, 1], bat: { ...bat, kwh: 0 } }).buy, 1));
test('balance and limits hold on 300 random systems', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    const n = 400, stepH = rnd() < 0.5 ? 1 : 1 / 12;
    const pv = Array.from({ length: n }, () => Math.max(0, rnd() * 9 - 3)), load = Array.from({ length: n }, () => rnd() * 5);
    const b = { kwh: rnd() * 40, minSoc: rnd() * 0.5, etaC: 0.85 + rnd() * 0.15, etaD: 0.85 + rnd() * 0.15, maxChargeKw: rnd() * 8, maxDischargeKw: rnd() * 8 };
    const r = simulate({ pv, load, stepH, bat: b, leak: rnd() * 0.1, exportLimitKw: rnd() < 0.5 ? 0 : rnd() * 5, inverterKw: 3 + rnd() * 8, trace: true });
    near(r.pv + r.buy + r.discharge, r.load + r.charge + r.sell + r.wasted, 1e-6);
    near(r.charge - r.discharge - r.lost, r.stored, 1e-6);
    for (const x of r.socSeries) assert.ok(x >= b.minSoc - 1e-9 && x <= 1 + 1e-9);
    for (const k of ['buy', 'sell', 'charge', 'discharge', 'wasted']) assert.ok(r[k] >= -1e-9, k);
  }
});
test('a bigger battery never buys more', () => {
  const pv = Array.from({ length: 2400 }, (_, i) => Math.max(0, 6 * Math.sin((i % 24 - 6) / 12 * Math.PI) * (0.3 + (i * 7 % 10) / 14))), load = Array(2400).fill(1.3);
  let last = Infinity;
  for (let k = 0; k <= 80; k += 4) { const b = simulate({ pv, load, bat: { ...bat, kwh: k, maxChargeKw: 50, maxDischargeKw: 50 } }).buy; assert.ok(b <= last + 1e-9); last = b; }
});
test('Meralco table is reproduced, including its zero-use charge', () => {
  for (const [k, b] of M.points) near(monthlyBill(k), b, 0.005);
  // Fixed customer charges: 17 + 6 pesos, plus 12% VAT.
  assert.ok(Math.abs(monthlyBill(0) - 25.76) < 0.5, String(monthlyBill(0)));
});
test('credit carries over and never pays out', () => {
  const r = billsWithCredit([{ buy: 100, sell: 400 }, { buy: 100, sell: 0 }], { netMetering: true });
  near(r[0].pay, 0); near(r[0].bank, 400 * M.exportCredit - monthlyBill(100)); near(r[1].pay, 0);
});
test('reads signs, keeps gaps out, never turns blanks into zero', () => {
  const r = readReport('\uFEFFTime,PV(W),Grid(W),Battery(W),Load(W),Battery SOC(%)\n2026-01-01 00:00:00,0,100,900,1000,50\n2026-01-01 00:05:00,--,0,0,0,50\n2026-01-01 00:10:00,3000,-500,-1500,1000,51\n');
  assert.equal(r.records.length, 2); assert.equal(r.problems.length, 1);
  const d = summarizePower(r.records)[0];
  near(d.sell, 500 / 12000); near(d.charge, 1500 / 12000); near(d.buy, 100 / 12000);
});
test('rejects unknown files', () => assert.throws(() => readReport('Time,Foo\n2026-01-01,1\n')));

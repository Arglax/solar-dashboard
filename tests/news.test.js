import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, parseFeed, merge } from '../tools/fetch-news.mjs';
const topic = (t, r) => classify(t, r)?.topic ?? null;
test('keeps what matters to a solar home', () => {
  assert.equal(topic('China to remove solar export tax rebates from April 1'), 'rebate');
  assert.equal(topic('Battery storage prices fall as lithium slides'), 'price');
  assert.equal(topic('ERC opens net metering to more households', 'PH'), 'rules');
  assert.equal(topic('Meralco rates up in December', 'PH'), 'rates');
});
test('drops the rest', () => {
  for (const t of ['Developer closes financing on 400MW solar plant in Texas', 'Stocks end higher', 'Maharashtra approves tariffs for 2GW/4GWh BESS procurement', 'US ROUNDUP: DOE HECO loan, FPL inaugurates 800MWh BESS', 'US solar sector braces for sweeping Section 232 tariffs', 'Sungrow signs 1.5GW solar PV deals in Australia', 'Phone battery tips']) assert.equal(topic(t), null, t);
  assert.equal(topic('Peso closes stronger', 'PH'), null);
});
test('decodes titles, refuses unsafe links, removes repeats', () => {
  const x = (t, l) => `<item><title><![CDATA[${t}]]></title><link>${l}</link><pubDate>Tue, 29 Dec 2026 01:00:00 GMT</pubDate></item>`;
  const got = parseFeed(x('Solar panel prices rise &#8211; again', 'https://a.example/1') + x('Solar panel prices jump', 'javascript:alert(1)') + x('Solar panel prices rise &#8211; again', 'https://a.example/2'), 'T');
  assert.equal(got.length, 2); assert.match(got[0].title, /–/); assert.equal(merge(got, Date.parse('2026-12-31')).length, 1);
});

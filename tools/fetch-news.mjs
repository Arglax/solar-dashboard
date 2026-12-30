// Builds data/news.json from publishers' own RSS feeds. Stores headline, link, source and date only.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const FEEDS = [
  ['PV Tech', 'https://www.pv-tech.org/feed/'],
  ['Energy-Storage.news', 'https://www.energy-storage.news/feed/'],
  ['Power Philippines', 'https://powerphilippines.com/feed/', 'PH'],
  ['BusinessWorld', 'https://www.bworldonline.com/feed/', 'PH'],
  ['Philstar', 'https://www.philstar.com/rss/business', 'PH'],
  ['Manila Bulletin', 'https://mb.com.ph/rss/business', 'PH'],
];

const TOPIC = /\b(solar|photovoltaics?|pv|bess|net[- ]metering|inverters?|(battery|energy) storage|home batter(y|ies)|lithium|lfp|polysilicon|sungrow)\b/i;
const PH = /\b(philippines?|filipinos?|meralco|manila|luzon|visayas|mindanao|napocor|ngcp)\b/i;
// Order matters: the first match names the reason the story is shown.
const TOPICS = [
  ['rebate', /(export|vat|tax).{0,25}rebate|rebate.{0,25}(export|vat|tax|abolish|scrap|cancel|remov)/i, 'Can raise the price of panels and batteries made in China.'],
  ['trade', /\b(tariffs?|anti-?dumping|import dut(y|ies)|safeguard dut(y|ies)|export (ban|controls?|curbs?))\b/i, 'Trade rules can change what equipment costs.'],
  ['price', /\b(prices?|pricing|costs?)\b.{0,60}\b(modules?|panels?|batter(y|ies)|cells?|polysilicon|lithium|inverters?|bess|storage|solar)\b|\b(modules?|panels?|batter(y|ies)|cells?|polysilicon|lithium|inverters?|bess|storage|solar)\b.{0,60}\b(prices?|pricing|costs?)\b/i, 'May affect what you pay for an upgrade.'],
  ['safety', /\b(fires?|recalls?|thermal runaway|cyber ?security|vulnerabilit(y|ies))\b/i, 'Safety news about equipment like yours.'],
];
const PH_RULES = /\b(net[- ]metering|rooftop|zero[- ]export|households?|homes?|residential|consumers?|permits?|erc|regulators?|rules|loans?|financing)\b/i;
const PH_RATE = /\bmeralco\b.{0,60}\b(rates?|bills?|charges?|kwh)\b|\b(power|electricity) (rates?|bills?)\b/i;
const HOME_TECH = /\b(residential|rooftop|home batter(y|ies)|home storage|household|hybrid inverters?|sungrow|sodium-ion)\b/i;
// News about one other country's market, or about grid-scale projects, does not change anything for a home here.
const ELSEWHERE = /\b(us|u\.s\.|usa|american?|trump|section 232|feoc|texas|california|canad(a|ian)|india(n|’s|'s)?|maharashtra|australian?|new zealand|german(y)?|europe(an)?|eu|uk|britain|spain|spanish|italy|egypt|türkiye|turkey|chile|brazil|japan|thailand|cop\d+)\b/i;
const GRID_SCALE = /\b(\d[\d,.]*\s?(gw|mw)(h|p)?|ppas?|tenders?|utility-scale|grid-forming|developers?|procurement|pipeline|ipo|foundations?|donates?|price band|price of (grid|speed)|midterms)\b/i;
const NOISE = /\b(podcast|webinar|sponsored|awards?|appoints?|year in review)\b/i;

export function classify(title, feedRegion) {
  if (NOISE.test(title)) return null;
  const ph = feedRegion === 'PH' || PH.test(title);
  if (ph && PH_RATE.test(title)) return { topic: 'rates', why: 'Changes what each kWh from the grid costs you.', ph };
  if (!TOPIC.test(title)) return null;
  if (TOPICS[0][1].test(title) && !/australia/i.test(title)) return { topic: 'rebate', why: TOPICS[0][2], ph };
  if (ph && PH_RULES.test(title) && /\b(regulator|erc|doe|rules|net[- ]metering)\b/i.test(title)) return { topic: 'rules', why: 'Philippine rules or programs for solar homes.', ph };
  if (GRID_SCALE.test(title) || (!ph && ELSEWHERE.test(title))) return null;
  for (const [topic, re, why] of TOPICS) if (re.test(title)) return { topic, why, ph };
  if (ph && PH_RULES.test(title)) return { topic: 'rules', why: 'Philippine rules or programs for solar homes.', ph };
  if (HOME_TECH.test(title)) return { topic: 'home', why: 'About home solar and home batteries.', ph };
  return null;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)
  .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const tag = (x, n) => decode(x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i'))?.[1] ?? '');

export function parseFeed(xml, source, region) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].flatMap(([x]) => {
    const title = tag(x, 'title'), url = tag(x, 'link'), t = Date.parse(tag(x, 'pubDate'));
    const c = title && /^https:\/\//.test(url) && Number.isFinite(t) ? classify(title, region) : null;
    return c ? [{ title, url, source, date: new Date(t).toISOString(), ...c }] : [];
  });
}

export function merge(items, now = Date.now(), days = 120) {
  const seen = new Set();
  return items.filter(i => Date.parse(i.date) <= now + 864e5 && Date.parse(i.date) > now - days * 864e5)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(i => { const k = i.title.toLowerCase().replace(/\W+/g, ' ').trim(); return !seen.has(k) && seen.add(k); })
    .slice(0, 80);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const got = await Promise.all(FEEDS.map(async ([source, url, region]) => {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'solar-dashboard-news/1.0' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const items = parseFeed(await r.text(), source, region);
      return { source, ok: true, items };
    } catch (e) { return { source, ok: false, error: e.message, items: [] }; }
  }));
  for (const g of got) console.log(g.source, g.ok ? `${g.items.length} relevant` : `FAILED ${g.error}`);
  if (!got.some(g => g.ok)) { console.error('Every feed failed. Keeping the old file.'); process.exit(1); }
  const items = merge(got.flatMap(g => g.items));
  const key = JSON.parse(await readFile(new URL('./news-key.json', import.meta.url), 'utf8')).filter(k => k.until >= new Date().toISOString().slice(0, 10));
  await writeFile(process.argv[2] ?? 'data/news.json', JSON.stringify({ updated: new Date().toISOString(), key, failed: got.filter(g => !g.ok).map(g => g.source), items }, null, 1));
  console.log(items.length, 'stories saved');
}

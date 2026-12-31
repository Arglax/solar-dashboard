// Plain explanations. "?" marks sit beside figures; every button, slider and box explains itself on hover, on a long press, or in help mode.
import { esc, showTip, hideTip } from './charts.js';

/** Beside a label or heading, found by its own words. */
export const TERMS = {
  // Dashboard
  'Hour by hour': 'One bar per hour. A taller bar means more power used. The colors show where it came from.',
  'Saved this day': 'What this power would have cost if you had bought all of it from the grid.',
  'Paid to the grid': 'What you bought this day, at your current rate for each kWh.',
  'Income you could not collect yet': 'Sun your panels could have made after the battery was full. With net metering you could sell it.',
  'What happened': 'The moments of this day that mattered most, found from your readings.',
  'Next 7 days': 'A forecast from the weather and from how your own panels usually perform.',
  'Solar panels': 'What the roof is making. Clouds, the time of day and a full battery all lower it.',
  'Your home': 'Everything switched on in the house, added together.',
  'Battery': 'How full the battery is. It charges from extra sun and feeds the house after dark.',
  'Grid': 'Power bought from your electric company. This is the part you pay for.',
  // History
  'Own power': 'The share of your use that came from your panels and battery instead of the grid.',
  'Average use': 'All the energy your home used, divided by the number of days.',
  'Saved so far': 'The bill you would have had without solar, less the bill you did have. Uses today\'s rates.',
  'Energy each month': 'Green is your own power. Blue is what you bought.',
  'Checkup': 'Automatic checks on your readings. Orange means it is worth a look.',
  // Simulator
  'Most I can spend': 'Your budget. The finder never suggests a build above this.',
  'Panels': 'How many panels to add. More panels help on cloudy days and fill a bigger battery.',
  'Batteries': 'How many batteries to add. They store extra sun for the night.',
  'Or try your own': 'Move a slider and everything on this page updates.',
  'Cost': 'From the cheapest to the most expensive usual prices, with parts, labor and a 10% allowance.',
  'Average bill': 'Your grid bill for a typical month, averaged over 11 years of weather.',
  'Pays for itself in': 'The cost divided by what you save each year.',
  'Battery fills up': 'How often the battery gets full. If this is low, the battery is too big for the panels.',
  'Battery runs out': 'How often it reaches its reserve before sunrise, so the grid takes over.',
  'Sun wasted': 'Sun your panels could make but nothing could use or store.',
  'Is the last battery worth it?': 'Each battery you add saves less than the one before. This shows when the next one stops being worth its price.',
  'What goes unused on a normal day': 'Look for the size where both lines are low.',
  'Parts list and cost': 'Everything an installer would normally quote. Compare it with a real quotation line by line.',
  'Where the money goes': 'Each block is a share of the total cost.',
  'Your monthly bill': 'Your average grid bill now, and with this build.',
  'rough guess': 'No reliable Philippine price was found for this part. Type your supplier\'s price over it.',
  'Spare allowance, 10%': 'Extra money for small parts and surprises. Most jobs need some of it.',
  'The panel': 'The model you would be adding. Its values set how much each panel makes and how much roof it needs.',
  'The battery': 'The model you would be adding. Its values set how much each battery stores and how long it should last.',
  // Specifications
  'Panel power': 'What one panel makes in full sun. Real output is usually lower.',
  'Length': 'The long side of the panel. Used for the roof space.', 'Width': 'The short side of the panel. Used for the roof space.',
  'Panel weight': 'Your roof must carry this, plus the rails.',
  'Efficiency': 'How much of the sunlight on the panel becomes power. Higher means less roof for the same power.',
  'Open-circuit voltage': 'Called Voc on the datasheet. Panels in a row add up, and the total must stay under the inverter\'s limit.',
  'Working current': 'Called Imp on the datasheet. It should not be above what one inverter input takes.',
  'Voltage rise in the cold': 'Called the temperature coefficient of Voc. Cold panels give a higher voltage, so the check allows for a cold morning.',
  'Roof space': 'Panels only. Leave extra room for walkways and shade.',
  'Total weight': 'All the units you are adding, without rails or cables.',
  'Voltage': 'Must match what your inverter accepts. Most home hybrids take 48 or 51.2 V.',
  'Capacity': 'Amp-hours. Voltage times amp-hours gives the energy stored.',
  'Energy stored': 'Voltage times capacity. This is the size sellers quote.',
  'You can use': 'What is left after the reserve that protects the battery.',
  'Safe depth of use': 'Called depth of discharge. The maker advises not to use more than this share.',
  'Highest current': 'The most it can charge or supply without a break. Voltage times current gives its power.',
  'Cycle life': 'One cycle is one full charge and discharge. A home battery does up to one a day.',
  'Warranty': 'The simulator calls a battery good if it pays for itself within this time.',
  'Battery weight': 'Heavy units need a solid wall or a floor stand.',
  // Compare every size
  '1. Your home': 'Taken from your readings and Settings.', '2. Your plans': 'Change these and every size is worked out again.', '3. Compare every size': 'Greener means a lower bill.',
  'Panels now': 'kWp is the most your panels make together in full sun.', 'Battery now': 'The full size, including the reserve.',
  'Credit for each kWh sold': 'What your electric company would pay for extra solar. Usually less than what you pay them.',
  'Change in your daily use': 'Use this if you plan to add an aircon, or to cut down.',
  'Move evening use to midday': 'Running laundry or a pump at noon uses sun directly, so the battery lasts longer.',
  'Highest average bill you accept': 'The page looks for the lowest-cost size that reaches this bill.',
  'Add panels': 'On top of what you have now.', 'Add battery': 'On top of what you have now.',
  'Your own power': 'The share of your use that would not come from the grid.', 'Months at zero': 'Out of 100 months, how many would end with nothing to pay.',
  'Worst month in 11 years': 'The highest bill in the whole test, usually a rainy month with heavy use.', 'Saves against today': 'Compared with your system as it is now.', 'Rough price': 'From the two prices you can type under What it costs.',
  'What it costs': 'These prices only rank the sizes. For a full parts list, use What if I buy this?',
  'Added panels, per kWp': 'The installed price for 1 kWp, which is about one and a half large panels.', 'Added battery, per kWh': 'The installed price for 1 kWh of battery.',
  // Reports
  'Month by month': 'Bills are estimates from your readings and rates. Your real bill can differ a little.',
  'PV array': 'Total panel power in full sun.', 'Battery (nominal)': 'Size on the label, before the reserve.', 'Reserve SOC': 'The level where the battery stops supplying the house.', 'Battery SOH': 'State of health. The capacity left compared with new.',
  'BMS current limit': 'The most the battery\'s own controller allows right now.', 'Pending faults': 'Faults the inverter is reporting. Zero is normal.', 'Specific yield (curtailed)': 'Energy per kWp each day. It is low here because output is held back when the battery is full.',
  'Self-sufficiency': 'Share of use not bought from the grid.', 'Battery round trip': 'Energy taken out divided by energy put in.', 'Equivalent full cycles': 'Total discharge divided by the battery size.', 'Est. curtailment': 'Sun the panels could have made while the battery was full.',
  'Nights at reserve SOC': 'Nights when the battery reached its reserve, and the usual hour.', 'PV strings': 'A string is a row of panels on one inverter input.', 'Grid voltage at the inverter': 'Normal supply is 230 V, plus or minus 10%.',
  'PV input limit': 'The most panel power the inverter accepts.', 'Voltage margin': 'How far the highest string voltage was below the limit.', 'Morning calibration (measured / model)': 'Real output divided by what the weather model expects, in hours when nothing is held back.',
  'Battery model against real import': 'How close the simulator comes to what you really bought.', 'Import while battery has charge': 'The small amount the inverter still takes from the grid.', 'Missing hours': 'Hours with no reading.', 'SOC': 'State of charge. How full the battery is.',
  // Settings
  'Solar panels, total': 'Add up the watts on every panel label, then divide by 1,000.', 'Battery size': 'The total on the battery labels, in kWh.', 'Battery reserve': 'The level where your battery stops supplying the house. It is set in the inverter app.', 'Credit for power you sell': 'Only matters once net metering is approved.',
  'Inverter output': 'The most power your inverter gives the house.', 'Most panels the inverter accepts': 'The PV limit on the inverter datasheet.', 'Most panel power it can use': 'The most power it takes from the panels at one time.',
  'Highest voltage per panel input': 'The maximum PV input voltage on the inverter datasheet.', 'Highest current per panel input': 'The maximum current per MPPT on the inverter datasheet.',
  'Family phones': 'Lets relatives see this dashboard on their own phones.', 'Live connection': 'Reads the inverter every 10 seconds. It only reads and never changes a setting.', 'Match your own bill': 'Corrects the peso amounts to your own rate.', 'Add readings from iSolarCloud': 'Fills in your history from files you download.', 'Your system': 'These sizes are used in every calculation.',
  'kWh on the bill': 'The energy used, printed on your bill.', 'Amount in pesos': 'The total for that same bill.',
};

/** Controls, by selector. The first match, going outward from what was touched, is shown. */
const CONTROLS = [
  ['nav [data-k=live]', 'Today at a glance: where power comes from and where it goes.'], ['nav [data-k=history]', 'Past days and months, and a health check.'], ['nav [data-k=planner]', 'Try more panels or batteries before you spend.'], ['nav [data-k=news]', 'News about prices, rules and safety for home solar.'], ['nav [data-k=reports]', 'Summaries to read, print or give to a technician.'],
  ['#theme', 'Switches between light and dark colors.'], ['#open', 'Your system sizes, family phones and live connection.'], ['#help', 'Turns explanations on. Then tap anything to see what it does.'], ['#close', 'Closes Settings without saving.'],
  ['#play', 'Plays the whole day, one hour at a time.'], ['#hr', 'Drag to see the power flow at any hour.'], ['#prev', 'The day before.'], ['#next', 'The day after.'], ['#pick', 'Jump to any day with readings.'],
  ['.node[data-n=solar]', 'Your panels. Tap for details.'], ['.node[data-n=home]', 'Your house. Tap for details.'], ['.node[data-n=battery]', 'Your battery. Tap for details.'], ['.node[data-n=grid]', 'Your electric company. Tap for details.'],
  ['#key button', 'Tap to hide or show this color in the chart.'], ['#bars .hit', 'Tap an hour to see its power flow above.'], ['#c .hit', 'Tap to open this month or day.'], ['#fcs .hit', 'The forecast for this day.'], ['#ratio .hit, #volt .hit', 'The reading for this day.'], ['#back', 'Returns to every month.'],
  ['[data-go=""]', 'Test a purchase and see if the money is well spent.'], ['[data-go="/sizes"]', 'A table of the monthly bill for many sizes.'], ['#md [data-v=""]', 'Add to the system you have. Your inverter stays.'], ['#md [data-v="1"]', 'Price a complete new system, inverter included.'],
  ['#bud', 'Your budget. The finder never goes above it.'], ['.view #find', 'Tries every mix within your budget and picks the one that costs you least over time.'], ['#p', 'Drag to add or remove panels.'], ['#b', 'Drag to add or remove batteries.'],
  ['[data-pick=panel]', 'Choose a real panel. Its datasheet values fill in below.'], ['[data-pick=battery]', 'Choose a real battery. Its datasheet values fill in below.'], ['[data-edit]', 'Lets you type the values from another brand\'s datasheet.'], ['[data-undo]', 'Puts the maker\'s values back.'], ['[data-spec]', 'Type the value from the datasheet.'], ['[data-src]', 'Opens the maker\'s own page.'],
  ['[data-p="-1"]', 'One step fewer panels.'], ['[data-p="1"]', 'One step more panels.'], ['[data-b="-1"]', 'One battery fewer.'], ['[data-b="1"]', 'One battery more.'], ['#bplay', 'Plays an average day with this build.'], ['#bhr', 'Drag to see any hour of an average day.'],
  ['.step', 'Minus takes one away. Plus adds one.'], ['.bs .slot, .bs .ghost, .bs .unit', 'Tap an empty spot to add one. Tap an added one to take it away.'], ['.cost button, #bom .key button', 'Shows where this part is in the picture and the list.'], ['#bom input', 'Type your supplier\'s price here.'], ['#bom #csv', 'Saves this list as a file for Excel or Sheets.'], ['#reset', 'Goes back to the market prices.'], ['#c1, #c2', 'Tap anywhere to try that battery size.'],
  ['#sell [data-v="0"]', 'Extra sun earns nothing. This is the usual case before approval.'], ['#sell [data-v="1"]', 'Extra sun earns a credit on your bill.'], ['#credit', 'Drag to the credit your electric company offers.'], ['#scale', 'Drag right if you will use more power, left for less.'], ['#shift', 'Drag to move some evening use to midday.'], ['#goal', 'Drag to the bill you can live with.'], ['#pp, #pb', 'Type the price from your installer.'], ['#mx button', 'Tap to see this size in detail.'], ['#un', 'Goes back to the lowest-cost size for your goal.'],
  ['[data-c]', 'Shows only this topic.'], ['.view a[target=_blank]:not([data-src])', 'Opens the full story on its own site.'], ['[data-w=owner]', 'Plain words, for the family.'], ['[data-w=technician]', 'Measurements and limits, for an installer or engineer.'], ['#print', 'Prints this page, or saves it as a PDF.'], ['.view #csv', 'Saves every hourly reading as a file for Excel or Sheets.'],
  ['dialog #find', 'Looks for a Sungrow inverter on this Wi-Fi. It only reads.'], ['#file', 'Choose the files you downloaded from iSolarCloud.'], ['#fields input, #bk, #bp', 'Type the value, then press Save settings.'], ['#form [type=submit]', 'Saves and works everything out again.'], ['#wipe', 'Clears readings saved in this browser. Your files stay.'], ['#leave', 'Stops showing the shared home here.'], ['#fl', 'Paste the whole family link.'], ['#fj', 'Opens the home from the link above.'], ['#on', 'Makes a private link for your family.'], ['#off', 'Ends sharing for every phone.'], ['#copy', 'Copies the link so you can send it.'],
  ['#add', 'Puts an icon for this dashboard on your phone.'], ['#again', 'Tries to reach the home again.'], ['a.btn', 'Opens the dashboard.'], ['.sky .sun, .sky .moon', 'Drag it across the sky to change the hour.'],
];
/** The label with a "?" beside it, if there is something to explain. */
export const tt = (label, shown = esc(label)) => TERMS[label] ? `<span class="tt">${shown}<button type="button" class="hp" data-h="${esc(label)}" aria-label="What is ${esc(label)}?">?</button></span>` : shown;
/** A tag that explains itself. */
export const tagged = (label, cls) => `<button type="button" class="tag ${cls}" data-h="${esc(label)}">${esc(label)}</button>`;
export function helpFor(el) {
  for (let e = el; e?.matches; e = e.parentElement) { if (e.matches('[data-h]')) return [e, TERMS[e.dataset.h]]; for (const [q, t] of CONTROLS) if (e.matches(q)) return [e, t]; }
  return null;
}

let wait = null, held = false, open = null, clicked = 0;
const root = document.documentElement, close = () => { clearTimeout(wait); if (open) { open = null; hideTip(); } };
function say(el, text) { const r = el.getBoundingClientRect(); open = el; showTip(esc(text), r.x + Math.min(r.width / 2, 120) - 14, r.y, r.bottom); }
const helping = () => root.classList.contains('helping');
export function setHelp(on) { root.classList.toggle('helping', on); document.querySelector('#help')?.setAttribute('aria-pressed', on); let b = document.querySelector('.helpbar'); if (!on) { b?.remove(); return close(); } if (!b) { b = document.createElement('p'); b.className = 'helpbar noprint'; b.setAttribute('role', 'status'); b.innerHTML = 'Tap anything to see what it does. <button type="button" class="btn">Done</button>'; b.lastChild.onclick = () => setHelp(false); document.body.append(b); } }

export function startHelp() {
  document.querySelector('#help').onclick = () => setHelp(!helping());
  addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || e.buttons || Date.now() - clicked < 500) return; const h = helpFor(e.target); if (h?.[0] === open) return; close(); if (!h || h[0].matches('.hit,#mx button')) return; wait = setTimeout(() => h[0].isConnected && say(...h), h[0].matches('[data-h]') ? 60 : 650); });
  addEventListener('pointerdown', e => { held = false; if (helping()) return; const h = helpFor(e.target); if (!h || h[0].matches('[data-h]')) return; close(); if (e.pointerType !== 'mouse' && !h[0].matches('input,select')) wait = setTimeout(() => { held = true; say(...h); }, 550); }, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { if (!open) clearTimeout(wait); }, true);
  addEventListener('scroll', close, { passive: true, capture: true });
  addEventListener('keydown', e => { if (e.key === 'Escape') { close(); if (helping()) setHelp(false); } });
  addEventListener('focusin', e => { if (e.target.matches?.('[data-h]') && e.target.matches(':focus-visible')) say(...helpFor(e.target)); }); addEventListener('focusout', close);
  addEventListener('contextmenu', e => { if (held) e.preventDefault(); });
  // A "?" always explains. In help mode, or after a long press, a tap explains instead of doing something.
  addEventListener('click', e => {
    if (e.target.closest?.('#help,.helpbar')) return; const h = helpFor(e.target), mark = h?.[0].matches('[data-h]');
    if (mark || held || helping()) { e.preventDefault(); e.stopPropagation(); if (held && !mark) { held = false; return; } if (h) say(...h); else close(); } else { clicked = Date.now(); close(); }
  }, true);
}

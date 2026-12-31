# Solar home

A plain-language dashboard and battery planner for homes with solar panels and a battery. Built for Sungrow systems. Not affiliated with Sungrow.

**Open it:** https://arglax.github.io/solar-dashboard/ (starts with a made-up sample home)

## What it does

- **Dashboard:** animated power flow you can play hour by hour, what happened that day, and a 7-day forecast.
- **History:** every month and day, with a checkup of panels, battery and wasted sun.
- **Planner:** slide a battery or panel size and see at once if it is still good, nearing the limit or overspending. It can pick the best build for a budget and write a priced parts list, for an upgrade or a whole new system. Everything is tested against 11 years of weather and your own daily use.
- **Real panels and batteries:** choose a model to load its datasheet values, or type the values of any other brand. The planner checks voltage, current and reserve against your inverter.
- **Explains itself:** a "?" sits beside every figure. Press the "?" at the top, then tap any button or slider to see what it does.
- **News:** only stories about prices, rules, safety and home solar.
- **Reports:** one page for the owner, one for technicians and engineers. Both print to PDF.

Works on phones and wide screens, in light and dark mode.

## Add your own readings

1. In iSolarCloud, open your plant, choose **Day**, then **Curve**, then the download icon, and pick CSV.
2. Drop the files on the page, or choose them in **Settings**.

Readings stay in your browser unless you turn on family sharing. The page only contacts Open-Meteo (weather for Metro Manila) and GitHub (news, and a shared home if you opened a family link).

## Live readings at home

The home collector runs on a computer in your house. It needs [Node.js](https://nodejs.org) 22 or newer and a Sungrow MG5RL to MG10RL inverter with a WiNet-S or WiNet-S2 module.

```
node collector/server.mjs --data D:/SolarHome --exports C:/Users/you/Downloads
```

Open http://localhost:8850, then **Settings**, then **Find my inverter**. The collector also picks up new iSolarCloud exports from the exports folder.

It only sends the Modbus read command, so it cannot change a setting. It answers only to the computer it runs on. It has been tested against a simulated inverter, not yet a real one.

## On phones, for the whole family

On the computer that runs the collector, open **Settings** and press **Share with family**. Scan the code or send the link.

- **iPhone:** open the link in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open the link in Chrome and install it, or use the [Android app](https://github.com/Arglax/solar-dashboard/releases/latest) (`tools/build-android.mjs` builds it).

Readings are locked on your computer with a key that exists only in the family link, then kept as an unlisted gist in your GitHub account. This needs the [GitHub command line tool](https://cli.github.com), signed in. **Stop sharing** deletes the gist. Phones keep the last readings and open without internet.

## How the sizing works

1. Measured output is compared with weather only in hours when the battery had room. This finds what the panels could make, not what they were allowed to make.
2. Each size runs hour by hour through every year since 2016, with days drawn from your own use.
3. Bills use Meralco's December 2026 table, or your own bill.
4. The cautious case assumes weaker afternoons and a hotter March to May when those months were not measured. The good case does not.

Panel and battery prices in the parts list are typical Philippine prices from December 2026. Lines marked *placeholder* are rough guesses. Type in your supplier's prices.

The technician report shows how closely the model matches your real grid use. Results are estimates. A licensed electrical engineer must check any design before you buy or install.

## Develop

No build step and no packages. `node --test` runs the tests. `node tools/fetch-news.mjs` refreshes the news file and `node tools/make-sample.mjs` rebuilds the sample home.

Weather data by [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Register numbers from Sungrow's residential hybrid inverter protocol V1.1.11.

# second wind

A running app for phones: training plans, voice-guided runs, GPS tracking and run history.

Open the app: https://littleappshelf.github.io/second-wind/

- **iPhone or iPad:** open the link in Safari, tap Share, then Add to Home Screen.
- **Android:** open the link in Chrome, open the menu, then Install app or Add to Home screen.

## What it does

- **Plans** for a first 5K, 5K, 10K, half marathon, marathon or general fitness, built around your days, weekly distance and race date. Paces come from a recent race using the Daniels and Gilbert formulas.
- **A short review** after each run compares it with the plan, your paces and your recent runs. It's written on your device by fixed rules.
- **Recovery plans** build back gently with easy running after a race, time off, or an injury or illness.
- **Runs** stay on your device. Back them up from Settings. FIT, GPX and Garmin's zip exports can be imported, and runs can be shared as GPX.
- **Garmin watches** can follow planned workouts, copied over as FIT files. The app explains how under Plan, Garmin watch.
- **Garmin sync** (optional) brings watch runs in automatically and free, using your own Garmin Connect Personal API key. Garmin doesn't accept requests from web apps, so the small go-between in `garmin-relay/` runs on your own Cloudflare Worker and passes on running activities only. The app installs it with a Deploy to Cloudflare link and walks through the rest under Settings, Garmin sync. Your key stays on your device.
- **Strava sync** (optional) talks to Strava straight from the device, using your own Strava API app, which needs a paid Strava subscription. Synced runs are refreshed on each open and removed after seven days without a sync, as Strava's API policy requires. No keys belong in this repository.
- **GPS needs the app open.** Web apps can't track location while the phone is locked, so the screen stays on and there's a pocket lock.

The training and tracking logic is in `core.js`. Garmin's FIT format is handled in `fit.js`, and reviews in `review.js`. Test them with `node --test *.test.mjs`.

`fonts/` holds Hanken Grotesk, under the SIL Open Font License (license file in the same folder).

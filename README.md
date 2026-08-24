# Calorie Tracker (PWA)

Personal calorie tracker. Runs entirely in the browser, installs to your iPhone
home screen, no Mac, no Xcode, no App Store, no signing, no expiry.

## What's included

- **Daily log** grouped by meal (Breakfast / Lunch / Dinner / Snack), with running
  calorie + macro totals, and arrows to browse other days.
- **Calendar view** — tap the 📅 icon or the date at the top to see a month grid.
  Days you've logged are colour-ringed by how close you landed to your calorie
  goal (green = within 100 kcal, blue = well under, red = over), with the day's
  total shown underneath the date. Tap any day to jump straight to it.
- **Daily goals** — set targets for calories, protein, fat, and carbs in ⚙️
  Settings. The daily totals card shows progress against each goal (as coloured
  circles for protein/fat/carbs), and the calendar colour-codes every day once a
  calorie goal is set. Any goal field can be left blank to skip tracking that one.
- **Search across three sources at once:**
  - **MINE** — foods you've added yourself, always searched first, works fully offline
  - **Common foods** — 43,858 well-documented branded products, curated from an
    Open Food Facts export and bundled directly into the app. Instant, fully
    offline, no live API involved — and since it's pre-curated (deduplicated,
    filtered to complete/well-documented entries), results are far cleaner than
    live-querying Open Food Facts turned out to be.
  - **USDA FoodData Central** — free, personal API key built in. Pulls from all
    four of its datasets at once: Branded (packaged products), Survey/FNDDS
    (generic composite dishes — this is where "a typical meat pie is X kcal"
    comes from without needing an exact brand match), and SR Legacy + Foundation
    Foods (raw/generic ingredients — chicken breast, broccoli, rice, etc.)

  Your own foods and the common-foods bundle both return instantly since
  they're local; USDA is fetched live and appended once it arrives. Results
  are grouped under clear section headers rather than mixed into one list,
  and sorted so the simplest, most generic match — e.g. plain "Beef Sausage"
  over "Sausage Roll With Onion Gravy" — floats to the top.
- **Typical serving sizes** — foods from Open Food Facts and USDA often come
  with a real-world serving size (e.g. "1 pie = 175g"), used as the default
  quantity when you log them instead of always starting at 100g. You can also
  set one yourself when adding a custom food. The matching chip is highlighted
  "typical" in the quantity screen.
- **Meal templates** — from a meal's "⋯" menu (once it has entries), save it as a
  named template. Apply a saved template from ⚙️ Settings → Meal templates to
  log the whole combo again onto the currently viewed day in one tap.
- **Recent foods** — opening the add-food search before typing anything shows
  your 8 most recently logged foods for instant re-adding, remembering the last
  quantity you used.
- **Edit a logged entry** — tap any entry in the day's log (not the delete ✕)
  to adjust its quantity without deleting and re-adding it.
- **Dark mode** — ⚙️ Settings → Appearance. Matches your device by default, or
  set Light/Dark explicitly.
- **Macro ratio chart** — the daily totals card shows a donut breaking down
  what share of your calories came from protein/fat/carbs, not just the raw grams.
- **Weight tracking** — ⚙️ Settings → Weight tracking. Log one weight reading
  per day and see a trend line once you have two or more.
- **Barcode scanning** — tap "Scan a barcode" in the add-food search sheet, point
  your camera at a product from about 15cm away with decent lighting. Checks your
  own saved foods first, then does a live Open Food Facts lookup by the exact
  barcode (this is a precise single-product lookup, unaffected by the search
  ranking issues that led to replacing OFF's text search with the bundled
  dataset above). Not found → drops you into manual entry with the barcode
  pre-filled — also scannable directly with the 📷 button next to that field.
- **Add your own foods** for anything not found anywhere — stored locally in your
  phone's browser storage (IndexedDB).

## A note on offline use

Your own foods and the 43,858-item common-foods bundle both work fully offline
since they're stored locally. Only the USDA portion of search needs a live
connection — if you're offline, MINE and Common foods results still show up
normally, USDA results just won't.

## USDA API key

A personal USDA FoodData Central API key is already built into the app, so search
works fully out of the box — no setup needed. If you ever want to swap in a
different key, tap the ⚙️ icon in the app, paste a new one (get a free one at
[fdc.nal.usda.gov/api-key-signup](https://fdc.nal.usda.gov/api-key-signup)), and
it's stored only in your phone's local browser storage.

## Requirements for barcode scanning

- Camera permission — your browser will prompt for this the first time you tap
  "Scan a barcode". Must be allowed for scanning to work.
- Internet connection to look up an unfamiliar barcode (checks your own saved
  foods first, then Open Food Facts). Products you've scanned before work
  offline from then on.

## Step 1 — Host it somewhere

A PWA needs to be served over HTTPS to be installable on iPhone (opening the HTML
file directly from your PC won't work for "Add to Home Screen"). Easiest free option:

**GitHub Pages**
1. Create a free GitHub account if you don't have one.
2. Create a new repository, upload every file in this folder (keep the same structure
   — `index.html` at the root, `css/`, `js/`, `data/`, `icons/` as subfolders). Note:
   `data/common_foods.json` is 8.3MB — GitHub's web upload handles this fine, it just
   takes a few extra seconds.
3. In the repo, go to Settings → Pages → set Source to your main branch, root folder.
4. GitHub gives you a URL like `https://yourname.github.io/calorie-tracker/` —
   that's the address you'll open on your phone.

(Netlify or Vercel work the same way if you'd rather use one of those — drag-and-drop
the folder in, get a URL, done.)

## Step 2 — Install it on your iPhone

1. Open the URL from Step 1 in **Safari** on your iPhone (must be Safari, not Chrome
   — only Safari can install PWAs to the home screen on iOS).
2. Tap the **Share** button (square with an arrow) at the bottom of the screen.
3. Scroll down and tap **"Add to Home Screen"**.
4. Tap **Add** in the top right.

A real app icon appears on your home screen. Opening it launches full-screen, no
Safari address bar, no browser chrome — behaves like any other installed app.

## Updating it later

Push changed files to the same GitHub repo (GitHub Pages updates automatically),
then reopen the app. The service worker is network-first for the app's own code,
so a normal reload should pick up changes. If it ever seems stuck on an old
version: DevTools → Application → Service Workers → Unregister, then Application
→ Storage → Clear site data, then reload.

## Project structure

```
index.html              - app shell, all screens/modals live in one page
manifest.json            - PWA metadata (name, icons, theme colour)
service-worker.js        - offline caching (network-first for app code, cache-first for data/icons)
css/styles.css           - all styling
js/db.js                 - IndexedDB layer (custom foods + log entries)
js/foods.js               - search logic: custom foods + bundled common foods + USDA
js/scanner.js             - barcode scanning + lookup
js/ocr.js                 - nutrition label photo OCR
js/app.js                - UI state, rendering, event handling
data/common_foods.json    - 43,858 curated branded foods, bundled for instant offline search
icons/                    - app icons for the home screen
```

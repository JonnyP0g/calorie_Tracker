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
  - **MINE** — foods you've added yourself or picked from a search before,
    always searched first, works fully offline
  - **Open Food Facts** — free, no key, strong on branded/packaged products
    including most Woolworths/Coles items, since it's built from real shoppers
    scanning real barcodes
  - **USDA FoodData Central** — free, personal API key built in. Pulls from all
    four of its datasets at once: Branded (packaged products), Survey/FNDDS
    (generic composite dishes — this is where "a typical meat pie is X kcal"
    comes from without needing an exact brand match), and SR Legacy + Foundation
    Foods (raw/generic ingredients — chicken breast, broccoli, rice, etc.)

  Local results (your own foods) show instantly; Open Food Facts and USDA are
  fetched in the background and appended once they arrive, grouped under clear
  section headers rather than mixed into one list, and sorted so the closest
  name matches float to the top. Tapping any online result automatically saves
  a local copy so it's instant and offline next time you search for it.
- **Typical serving sizes** — foods from Open Food Facts and USDA often come
  with a real-world serving size (e.g. "1 pie = 175g"), used as the default
  quantity when you log them instead of always starting at 100g. You can also
  set one yourself when adding a custom food. The matching chip is highlighted
  "typical" in the quantity screen.
- **Barcode scanning** — tap "Scan a barcode" in the add-food search sheet, point
  your camera at a product from about 15cm away with decent lighting. The scan box
  is wide and short to match 1D barcodes (EAN/UPC), and uses your phone's native
  barcode reader when available for much more reliable detection. Checks your own
  saved foods first, then Open Food Facts. Not found → drops you into manual entry
  with the barcode pre-filled.
- **Add your own foods** for anything not found anywhere — stored locally in your
  phone's browser storage (IndexedDB).

## A note on offline use

Every new search needs an internet connection now (previously the app had a
bundled offline reference database — that's been removed in favour of much
broader live search coverage from Open Food Facts and USDA). Anything you've
searched, logged, or scanned before is cached locally and works fully offline
from then on — it's only a brand-new search for something you've never looked
up before that needs signal.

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
   — `index.html` at the root, `css/`, `js/`, `icons/` as subfolders).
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
service-worker.js        - offline caching (network-first for app code)
css/styles.css           - all styling
js/db.js                 - IndexedDB layer (custom foods + log entries)
js/foods.js               - search logic: custom foods + Open Food Facts + USDA
js/scanner.js             - barcode scanning + lookup
js/app.js                - UI state, rendering, event handling
icons/                    - app icons for the home screen
```

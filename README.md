# Calorie Tracker (PWA)

Personal calorie tracker backed by the Australian Food Composition Database (AFCD)
— 1,588 foods with calories, protein, fat, carbs, sugars, fibre, and sodium per 100g.
Runs entirely in the browser, installs to your iPhone home screen, works fully offline
after first load. No Mac, no Xcode, no App Store, no signing, no expiry.

## What's included

- **Daily log** grouped by meal (Breakfast / Lunch / Dinner / Snack), with running
  calorie + macro totals, and arrows to browse other days.
- **Calendar view** — tap the 📅 icon or the date at the top to see a month grid.
  Days you've logged are colour-ringed by how close you landed to your calorie
  goal (green = within 100 kcal, blue = well under, orange = over), with the
  day's total shown underneath the date. Tap any day to jump straight to it.
- **Daily goals** — set targets for calories, protein, fat, and carbs in ⚙️
  Settings. The daily totals card shows progress against each goal, and the
  calendar colour-codes every day once a calorie goal is set. Any goal field can
  be left blank to skip tracking that one.
- **Search across four sources at once:**
  - **MINE** — foods you've added yourself, always searched first, works offline
  - **AFCD** — the bundled 1,588 raw-ingredient reference database
  - **OFF** (Open Food Facts) — free, no key, strong on branded/packaged products
    including most Woolworths/Coles items, since it's built from real shoppers
    scanning real barcodes
  - **USDA / USDA · typical** — USDA FoodData Central's Branded and Survey (FNDDS)
    datasets. FNDDS is the "typical value" dataset: this is where generic composite
    dishes live (e.g. "a typical meat pie is X kcal") without needing an exact
    brand match.

  Local results (MINE + AFCD) show instantly; OFF and USDA are fetched in the
  background and appended once they arrive, grouped under clear section
  headers (Your foods / Reference database / Open Food Facts / USDA) rather
  than mixed into one list, and sorted so the closest name matches float to
  the top. Tapping any online result automatically saves a local copy so it's
  instant and offline next time you search for it.
- **Typical serving sizes** — foods from Open Food Facts and USDA often come
  with a real-world serving size (e.g. "1 pie = 175g"), which is used as the
  default quantity when you log them instead of always starting at 100g. You
  can also set one yourself when adding a custom food. The matching chip is
  highlighted "typical" in the quantity screen.
- **Barcode scanning** — tap "Scan a barcode" in the add-food search sheet, point
  your camera at a product from about 15cm away with decent lighting. The scan box
  is wide and short to match 1D barcodes (EAN/UPC), and uses your phone's native
  barcode reader when available for much more reliable detection. Checks your own
  saved foods first, then Open Food Facts. Not found → drops you into manual entry
  with the barcode pre-filled.
- **Add your own foods** for anything not found anywhere — stored locally in your
  phone's browser storage (IndexedDB).
- Works offline once installed for everything except brand-new searches against
  OFF/USDA (those need internet; anything you've searched or logged before doesn't).

## USDA API key

A personal USDA FoodData Central API key is already built into the app, so search
works fully out of the box — no setup needed. If you ever want to swap in a
different key, tap the ⚙️ icon in the app, paste a new one (get a free one at
[fdc.nal.usda.gov/api-key-signup](https://fdc.nal.usda.gov/api-key-signup)), and
it's stored only in your phone's local browser storage.

## Requirements for barcode scanning

- Camera permission — your browser will prompt for this the first time you tap
  "Scan a barcode". Must be allowed for scanning to work.
- Internet connection for the first scan of an unfamiliar product (to reach Open
  Food Facts) and to load the scanner library itself. Products you've scanned
  before work offline from then on.
- AFCD only has generic foods, not specific ad-hoc grocery items — Open Food Facts
  fills that gap for anything with a barcode. Very obscure or Australian-only
  regional products may occasionally not be in Open Food Facts either; those fall
  back to manual entry same as before.

## Step 1 — Host it somewhere

A PWA needs to be served over HTTPS to be installable on iPhone (opening the HTML
file directly from your PC won't work for "Add to Home Screen"). Easiest free option:

**GitHub Pages**
1. Create a free GitHub account if you don't have one.
2. Create a new repository, upload every file in this folder (keep the same structure
   — `index.html` at the root, `css/`, `js/`, `data/`, `icons/` as subfolders).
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

If you make changes to the code, push them to the same GitHub repo (GitHub Pages
updates automatically), then just reopen the app on your phone — the service worker
checks for updates each time it's opened.

## Project structure

```
index.html              - app shell, all screens/modals live in one page
manifest.json            - PWA metadata (name, icons, theme colour)
service-worker.js        - offline caching
css/styles.css           - all styling
js/db.js                 - IndexedDB layer (custom foods + log entries)
js/foods.js               - search logic combining AFCD JSON + custom foods
js/app.js                - UI state, rendering, event handling
data/foods.json           - the 1,588-food AFCD reference database
icons/                    - app icons for the home screen
```

## Known limitation to flag

AFCD only has generic foods (e.g. "Chicken breast, grilled"), not branded/packaged
products (e.g. "Woolworths Free Range Chicken Breast Fillets"). For packaged food,
check the nutrition panel and add it as a custom food — this is exactly what Phase 2's
barcode scanning will automate.

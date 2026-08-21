# Calorie Tracker (PWA)

Personal calorie tracker backed by the Australian Food Composition Database (AFCD)
— 1,588 foods with calories, protein, fat, carbs, sugars, fibre, and sodium per 100g.
Runs entirely in the browser, installs to your iPhone home screen, works fully offline
after first load. No Mac, no Xcode, no App Store, no signing, no expiry.

## What's included

- **Daily log** grouped by meal (Breakfast / Lunch / Dinner / Snack), with running
  calorie + macro totals, and arrows to browse other days.
- **Search** across the bundled AFCD database and any foods you've added yourself.
- **Add your own foods** for anything AFCD doesn't have — stored locally in your
  phone's browser storage (IndexedDB), separate from the AFCD reference data.
- Works offline once installed (a service worker caches everything on first visit).

## Not included yet (Phase 2)

Barcode scanning was left out of this first build so the core logging could be
tested first. Adding it later means:
- `getUserMedia` + a JS barcode-reading library (e.g. `html5-qrcode`) for the camera
- Open Food Facts API (free, no key) to look up a scanned barcode
- Cache the result into the `customFoods` store with the barcode attached

Nothing in the current structure needs to change to add this — `customFoods` already
has a `barcode` field and `findByBarcode()` waiting to be wired to a scan button.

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

/**
 * Barcode scanning + product lookup.
 *
 * Flow when a barcode is decoded:
 *  1. Check customFoods locally first (instant, offline, works for anything
 *     scanned before).
 *  2. If not found, query Open Food Facts (free, no API key, huge product
 *     coverage including most Australian supermarket brands). If found,
 *     save it into customFoods tagged with the barcode so next time it's
 *     an instant local hit.
 *  3. If neither has it, hand back to the caller with `null` so the UI can
 *     fall back to manual entry with the barcode pre-filled.
 */

const Scanner = {
  _instance: null,
  _onResult: null,

  async open(onResult) {
    this._onResult = onResult;
    const overlay = document.getElementById('scannerOverlay');
    const hint = document.getElementById('scannerHint');
    overlay.classList.add('open');
    hint.textContent = 'Hold steady ~15cm away, good lighting helps';

    if (!window.Html5Qrcode) {
      hint.textContent = 'Scanner failed to load. Check your internet connection and try again.';
      return;
    }

    this._instance = new Html5Qrcode('scannerReader');

    const config = {
      fps: 20,
      // 1D barcodes (EAN/UPC) are wide and short — a square scan box crops
      // off the ends of the barcode. A wide, short box matches the shape
      // of the code itself and detects far more reliably.
      qrbox: (viewfinderWidth, viewfinderHeight) => {
        const width = Math.round(viewfinderWidth * 0.85);
        const height = Math.round(Math.min(viewfinderHeight * 0.35, width * 0.4));
        return { width, height };
      },
      formatsToSupport: window.Html5QrcodeSupportedFormats
        ? [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
          ]
        : undefined,
      // Uses the phone's native barcode reader when available (much better
      // at 1D barcodes than the JS fallback), silently falls back otherwise.
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    };

    try {
      await this._instance.start(
        { facingMode: 'environment' },
        config,
        (decodedText) => this._handleDecoded(decodedText),
        () => {} // per-frame decode failures are normal, ignore
      );
    } catch (err) {
      hint.textContent = 'Camera access denied or unavailable. You can add the food manually instead.';
    }
  },

  async close() {
    const overlay = document.getElementById('scannerOverlay');
    overlay.classList.remove('open');
    if (this._instance) {
      try {
        await this._instance.stop();
        this._instance.clear();
      } catch (e) {
        // already stopped, ignore
      }
      this._instance = null;
    }
  },

  async _handleDecoded(barcode) {
    // Prevent multiple fires for the same code while we're processing.
    if (this._processing) return;
    this._processing = true;

    const hint = document.getElementById('scannerHint');
    hint.textContent = `Found barcode ${barcode} — looking it up…`;

    await this.close();

    const callback = this._onResult;
    this._processing = false;
    if (callback) callback(barcode);
  },

  /** Looks up a barcode locally first, then Open Food Facts. Returns a Food-shaped object, or null. */
  async lookup(barcode) {
    const local = await Foods.findByBarcode(barcode);
    if (local) return local;

    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
      const data = await res.json();
      if (data.status !== 1 || !data.product) return null;

      const p = data.product;
      const n = p.nutriments || {};
      const name = p.product_name || p.product_name_en || p.generic_name || 'Unknown product';

      const food = {
        name,
        calories: n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : 0),
        proteinG: n['proteins_100g'] || 0,
        fatG: n['fat_100g'] || 0,
        satFatG: n['saturated-fat_100g'] || 0,
        carbsG: n['carbohydrates_100g'] || 0,
        sugarsG: n['sugars_100g'] || 0,
        fibreG: n['fiber_100g'] || 0,
        sodiumMg: n['sodium_100g'] ? n['sodium_100g'] * 1000 : 0,
        barcode,
      };

      // Cache it locally so future scans of this product are instant + offline.
      const id = await Store.addCustomFood(food);
      return { ...food, id, isCustom: true };
    } catch (err) {
      return null; // no internet, or Open Food Facts doesn't have it
    }
  },
};

window.Scanner = Scanner;

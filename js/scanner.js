/**
 * Barcode scanning + product lookup, using Quagga2 (purpose-built for 1D
 * retail barcodes — EAN/UPC — unlike general QR libraries which handle
 * these unreliably).
 *
 * Flow when a barcode is decoded:
 *  1. Check customFoods locally first (instant, offline).
 *  2. If not found, query Open Food Facts. If found, cache it locally.
 *  3. If neither has it, hand back null so the UI falls back to manual entry.
 */

const Scanner = {
  _running: false,
  _onResult: null,
  _processing: false,

  async open(onResult) {
    this._onResult = onResult;
    const overlay = document.getElementById('scannerOverlay');
    const hint = document.getElementById('scannerHint');
    overlay.classList.add('open');
    hint.textContent = 'Hold steady ~15cm away, good lighting helps';

    if (!window.Quagga) {
      hint.textContent = 'Scanner failed to load. Check your internet connection and try again.';
      return;
    }

    // Let the overlay finish becoming visible before Quagga measures the
    // container, otherwise it can size itself against a zero-height element.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const target = document.getElementById('scannerReader');

    Quagga.init(
      {
        inputStream: {
          type: 'LiveStream',
          target,
          constraints: { facingMode: 'environment' },
        },
        locator: { patchSize: 'medium', halfSample: true },
        numOfWorkers: 2,
        frequency: 10,
        decoder: {
          readers: ['ean_reader', 'ean_8_reader', 'upc_reader', 'upc_e_reader', 'code_128_reader'],
        },
        locate: true,
      },
      (err) => {
        if (err) {
          hint.textContent = 'Camera access denied or unavailable. You can add the food manually instead.';
          return;
        }
        Quagga.start();
        this._running = true;
      }
    );

    Quagga.onDetected((result) => this._handleDecoded(result.codeResult.code));
  },

  async close() {
    const overlay = document.getElementById('scannerOverlay');
    overlay.classList.remove('open');
    if (this._running) {
      try {
        Quagga.offDetected();
        Quagga.stop();
      } catch (e) {
        // already stopped, ignore
      }
      this._running = false;
    }
  },

  async _handleDecoded(barcode) {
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

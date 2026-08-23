/**
 * Searches the user's own custom foods (IndexedDB, instant, offline) combined
 * with two online sources:
 *  - Open Food Facts (free, no key) — branded/packaged products, strong on AU brands
 *  - USDA FoodData Central (free, needs a personal API key) — Branded, Survey
 *    (FNDDS, generic composite dishes), SR Legacy and Foundation Foods (raw/
 *    generic ingredients — this is what covers the AFCD-style "raw chicken
 *    breast" type of search now that AFCD itself has been removed)
 *
 * External results are normalized into the same Food shape as custom foods
 * so the rest of the app doesn't need to know where a result came from.
 */

const USDA_KEY_STORAGE = 'usdaApiKey';
const USDA_DEFAULT_KEY = 'fJ2WelEHa7i7dHbqGkaSkrba9y2SfUglI2QYUtLk';

const Foods = {
  getUsdaApiKey() {
    return localStorage.getItem(USDA_KEY_STORAGE) || USDA_DEFAULT_KEY;
  },

  setUsdaApiKey(key) {
    if (key && key.trim()) {
      localStorage.setItem(USDA_KEY_STORAGE, key.trim());
    } else {
      localStorage.removeItem(USDA_KEY_STORAGE);
    }
  },

  hasCustomUsdaKey() {
    return !!localStorage.getItem(USDA_KEY_STORAGE);
  },

  _fromCustom(row) {
    return {
      id: row.id,
      name: row.name,
      calories: row.calories,
      proteinG: row.proteinG,
      fatG: row.fatG,
      satFatG: row.satFatG || 0,
      carbsG: row.carbsG,
      sugarsG: row.sugarsG || 0,
      fibreG: row.fibreG || 0,
      sodiumMg: row.sodiumMg || 0,
      isCustom: true,
      barcode: row.barcode || null,
      defaultServingG: row.defaultServingG || null,
      source: 'MINE',
    };
  },

  /** Parses a serving size string like "45 g", "330ml", "1.5 oz" into grams (approximate for ml/oz). */
  _parseServingGrams(str) {
    if (!str) return null;
    const match = String(str).match(/([\d.]+)\s*(g|ml|kg|l|oz)/i);
    if (!match) return null;
    const value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();
    if (unit === 'g' || unit === 'ml') return Math.round(value);
    if (unit === 'kg' || unit === 'l') return Math.round(value * 1000);
    if (unit === 'oz') return Math.round(value * 28.35);
    return null;
  },

  /** Normalizes an Open Food Facts product into the shared Food shape, or null if unusable. */
  _fromOpenFoodFacts(product) {
    const n = product.nutriments || {};
    const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
    if (kcal == null) return null; // skip products with no usable energy value

    const name = product.product_name || product.product_name_en || product.generic_name;
    if (!name) return null;

    const brand = product.brands ? product.brands.split(',')[0].trim() : '';
    const displayName = brand && !name.toLowerCase().includes(brand.toLowerCase())
      ? `${name} (${brand})`
      : name;

    const defaultServingG = product.serving_quantity
      ? Math.round(parseFloat(product.serving_quantity))
      : this._parseServingGrams(product.serving_size);

    return {
      id: `off-${product.code}`,
      name: displayName,
      calories: kcal,
      proteinG: n['proteins_100g'] || 0,
      fatG: n['fat_100g'] || 0,
      satFatG: n['saturated-fat_100g'] || 0,
      carbsG: n['carbohydrates_100g'] || 0,
      sugarsG: n['sugars_100g'] || 0,
      fibreG: n['fiber_100g'] || 0,
      sodiumMg: n['sodium_100g'] ? n['sodium_100g'] * 1000 : 0,
      isCustom: false,
      barcode: product.code || null,
      defaultServingG: defaultServingG || null,
      source: 'OFF',
    };
  },

  /** Pulls a nutrient value out of a USDA foodNutrients array, tolerant of field-name variants. */
  _usdaNutrient(nutrients, number) {
    const match = (nutrients || []).find(
      (n) => String(n.nutrientNumber ?? n.number) === String(number)
    );
    if (!match) return 0;
    return match.value ?? match.amount ?? 0;
  },

  _fromUsda(food) {
    const n = food.foodNutrients || [];
    const kcal = this._usdaNutrient(n, 1008);
    if (!kcal) return null; // skip entries with no energy data

    const brand = food.brandOwner || food.brandName;
    const rawName = food.description || 'Unknown food';
    const name = brand && !rawName.toLowerCase().includes(brand.toLowerCase())
      ? `${titleCase(rawName)} (${brand})`
      : titleCase(rawName);

    let defaultServingG = null;
    if (food.servingSize && food.servingSizeUnit) {
      const unit = String(food.servingSizeUnit).toLowerCase();
      if (unit === 'g' || unit === 'ml') defaultServingG = Math.round(food.servingSize);
      else if (unit === 'oz') defaultServingG = Math.round(food.servingSize * 28.35);
    }

    return {
      id: `usda-${food.fdcId}`,
      name,
      calories: kcal,
      proteinG: this._usdaNutrient(n, 1003),
      fatG: this._usdaNutrient(n, 1004),
      satFatG: this._usdaNutrient(n, 1258),
      carbsG: this._usdaNutrient(n, 1005),
      sugarsG: this._usdaNutrient(n, 2000),
      fibreG: this._usdaNutrient(n, 1079),
      sodiumMg: this._usdaNutrient(n, 1093),
      isCustom: false,
      defaultServingG,
      source: this._usdaSourceLabel(food.dataType),
    };
  },

  _usdaSourceLabel(dataType) {
    if (dataType === 'Branded') return 'USDA';
    if (dataType === 'Survey (FNDDS)') return 'USDA · typical';
    return 'USDA · raw'; // SR Legacy, Foundation
  },

  async _searchOpenFoodFacts(query) {
    try {
      const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=25`;
      const res = await fetch(url);
      const data = await res.json();
      return (data.products || [])
        .map((p) => this._fromOpenFoodFacts(p))
        .filter(Boolean);
    } catch (err) {
      return []; // no internet, or OFF unreachable — fail quietly
    }
  },

  async _searchUsda(query) {
    try {
      const key = this.getUsdaApiKey();
      const dataTypes = encodeURIComponent('Branded,Survey (FNDDS),SR Legacy,Foundation');
      const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${key}&query=${encodeURIComponent(query)}&dataType=${dataTypes}&pageSize=25`;
      const res = await fetch(url);
      if (!res.ok) return []; // e.g. rate limit hit
      const data = await res.json();
      return (data.foods || [])
        .map((f) => this._fromUsda(f))
        .filter(Boolean);
    } catch (err) {
      return [];
    }
  },

  /**
   * A name matches a query if every word in the query appears somewhere in
   * the name, in any order — so "raw chicken" matches "Chicken breast, raw"
   * as well as "Raw chicken thigh". This gives far better recall than a
   * single-substring check, especially for the AFCD names which tend to be
   * written as "Food, descriptor, descriptor".
   */
  _matches(name, queryWords) {
    const n = name.toLowerCase();
    return queryWords.every((w) => n.includes(w));
  },

  /**
   * Sorts matches so the simplest, most generic result comes first — e.g.
   * for "sausage", a plain "Beef Sausage" should outrank "Sausage Roll With
   * Onion Gravy". Priority order: an exact name match, then whether the
   * query appears as a whole word (not just a substring) anywhere in the
   * name, then fewest total words (fewer descriptors = simpler item), then
   * shortest name as a final tiebreak.
   */
  _sortByRelevance(items, query) {
    const q = query.toLowerCase().trim();
    const qEscaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wholeWordRe = new RegExp(`\\b${qEscaped}\\b`);
    const words = q.split(/\s+/).filter(Boolean);

    const score = (item) => {
      const n = (item && typeof item.name === 'string' ? item.name : '').toLowerCase();
      // Genuine matches always rank above anything the API returned that
      // doesn't actually contain the search term in its name (e.g. matched
      // via ingredients or category text instead) — but those still show,
      // just at the bottom, rather than being hidden outright.
      const containsAll = words.every((w) => n.includes(w)) ? 0 : 1;
      const exact = n === q ? 0 : 1;
      const wholeWord = wholeWordRe.test(n) ? 0 : 1;
      const wordCount = n.split(/\s+/).filter(Boolean).length;
      return [containsAll, exact, wholeWord, wordCount, n.length];
    };

    return items.sort((a, b) => {
      const sa = score(a);
      const sb = score(b);
      for (let i = 0; i < sa.length; i++) {
        if (sa[i] !== sb[i]) return sa[i] - sb[i];
      }
      return 0;
    });
  },

  /**
   * Local results (your own custom foods) return instantly and work
   * offline. Everything else comes from the online sources below.
   */
  async searchLocal(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return { custom: [] };
    const words = q.split(/\s+/).filter(Boolean);

    const customs = await Store.allCustomFoods();
    const customMatches = this._sortByRelevance(
      customs.filter((f) => this._matches(f.name, words)).map((f) => this._fromCustom(f)),
      q
    );

    return { custom: customMatches };
  },

  /** External results (OFF + USDA), grouped separately, fetched in parallel.
   * Not hard-filtered by name — the APIs sometimes match via ingredients or
   * category text rather than the product name itself, and filtering those
   * out entirely risked emptying the list completely. Instead genuine name
   * matches are ranked to the top by _sortByRelevance, with anything looser
   * still visible further down rather than hidden. */
  async searchExternal(query) {
    const q = query.trim();
    if (q.length < 2) return { off: [], usda: [] };
    const [off, usda] = await Promise.all([
      this._searchOpenFoodFacts(q),
      this._searchUsda(q),
    ]);
    return {
      off: this._sortByRelevance(off, q),
      usda: this._sortByRelevance(usda, q),
    };
  },

  async findByBarcode(barcode) {
    const row = await Store.findCustomFoodByBarcode(barcode);
    return row ? this._fromCustom(row) : null;
  },
};

function titleCase(str) {
  return str
    .toLowerCase()
    .split(' ')
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

window.Foods = Foods;

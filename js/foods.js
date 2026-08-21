/**
 * Loads and searches the AFCD reference database (bundled JSON, read-only,
 * kept in memory) combined with the user's custom foods (IndexedDB).
 */

/**
 * Loads and searches the AFCD reference database (bundled JSON, read-only,
 * kept in memory) combined with:
 *  - the user's custom foods (IndexedDB)
 *  - Open Food Facts (free, no key) — strong for branded/packaged AU products
 *  - USDA FoodData Central (free, needs a personal API key) — Branded +
 *    Survey (FNDDS) data, which is where generic composite dishes like
 *    "meat pie" or "chicken schnitzel" live with typical nutrient values
 *
 * External results are normalized into the same Food shape as AFCD/custom
 * so the rest of the app doesn't need to know where a result came from.
 */

const USDA_KEY_STORAGE = 'usdaApiKey';
const USDA_DEFAULT_KEY = 'fJ2WelEHa7i7dHbqGkaSkrba9y2SfUglI2QYUtLk';

const Foods = {
  _afcd: null,

  async loadAfcd() {
    if (this._afcd) return this._afcd;
    const res = await fetch('data/foods.json');
    this._afcd = await res.json();
    return this._afcd;
  },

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

  /** Normalizes a raw AFCD row into the shape the UI expects. */
  _fromAfcd(row) {
    return {
      id: row.food_id,
      name: row.name,
      calories: row.calories,
      proteinG: row.protein_g,
      fatG: row.fat_g,
      satFatG: row.sat_fat_g,
      carbsG: row.carbs_g,
      sugarsG: row.sugars_g,
      fibreG: row.fibre_g,
      sodiumMg: row.sodium_mg,
      isCustom: false,
      source: 'AFCD',
    };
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
      source: 'MINE',
    };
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
      source: food.dataType === 'Branded' ? 'USDA' : 'USDA · typical',
    };
  },

  async _searchOpenFoodFacts(query) {
    try {
      const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=12`;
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
      const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${key}&query=${encodeURIComponent(query)}&dataType=Branded,Survey%20(FNDDS)&pageSize=12`;
      const res = await fetch(url);
      if (!res.ok) return []; // e.g. DEMO_KEY rate limit hit
      const data = await res.json();
      return (data.foods || [])
        .map((f) => this._fromUsda(f))
        .filter(Boolean);
    } catch (err) {
      return [];
    }
  },

  /**
   * Local results (custom + AFCD) return instantly and are always shown
   * first. External results (OFF + USDA) are fetched in parallel and
   * appended once they arrive — the caller re-renders as each batch lands.
   */
  async searchLocal(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];

    const [afcd, customs] = await Promise.all([this.loadAfcd(), Store.allCustomFoods()]);

    const customMatches = customs
      .filter((f) => f.name.toLowerCase().includes(q))
      .map((f) => this._fromCustom(f));

    const afcdMatches = afcd
      .filter((f) => f.name.toLowerCase().includes(q))
      .slice(0, 40)
      .map((f) => this._fromAfcd(f));

    return [...customMatches, ...afcdMatches];
  },

  async searchExternal(query) {
    const q = query.trim();
    if (q.length < 2) return [];
    const [off, usda] = await Promise.all([
      this._searchOpenFoodFacts(q),
      this._searchUsda(q),
    ]);
    return [...off, ...usda];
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

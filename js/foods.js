/**
 * Loads and searches the AFCD reference database (bundled JSON, read-only,
 * kept in memory) combined with the user's custom foods (IndexedDB).
 */

const Foods = {
  _afcd: null,

  async loadAfcd() {
    if (this._afcd) return this._afcd;
    const res = await fetch('data/foods.json');
    this._afcd = await res.json();
    return this._afcd;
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
    };
  },

  async search(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];

    const [afcd, customs] = await Promise.all([this.loadAfcd(), Store.allCustomFoods()]);

    const customMatches = customs
      .filter((f) => f.name.toLowerCase().includes(q))
      .map((f) => this._fromCustom(f));

    const afcdMatches = afcd
      .filter((f) => f.name.toLowerCase().includes(q))
      .slice(0, 60)
      .map((f) => this._fromAfcd(f));

    return [...customMatches, ...afcdMatches];
  },

  async findByBarcode(barcode) {
    const row = await Store.findCustomFoodByBarcode(barcode);
    return row ? this._fromCustom(row) : null;
  },
};

window.Foods = Foods;

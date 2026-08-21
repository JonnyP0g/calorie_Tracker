/* ---------------- State ---------------- */

const state = {
  selectedDay: new Date(),
  entries: [],
  activeMealForSearch: null,
  activeFoodForLog: null,
};

const kMealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

/* ---------------- DOM refs ---------------- */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const dayLabelEl = $('#dayLabel');
const daySubEl = $('#daySub');
const totalsEl = $('#totals');
const mealsEl = $('#meals');

/* ---------------- Day formatting ---------------- */

function isToday(d) {
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

function formatDay(d) {
  if (isToday(d)) return { main: 'Today', sub: d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) };
  return {
    main: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
    sub: '',
  };
}

/* ---------------- Rendering ---------------- */

function round(n) { return Math.round(n); }

function renderDayBar() {
  const { main, sub } = formatDay(state.selectedDay);
  dayLabelEl.textContent = main;
  daySubEl.textContent = sub;
}

function renderTotals() {
  const totals = state.entries.reduce(
    (acc, e) => {
      const factor = e.gramsConsumed / 100;
      acc.kcal += e.calories * factor;
      acc.protein += e.proteinG * factor;
      acc.fat += e.fatG * factor;
      acc.carbs += e.carbsG * factor;
      return acc;
    },
    { kcal: 0, protein: 0, fat: 0, carbs: 0 }
  );

  totalsEl.innerHTML = `
    <div class="kcal">${round(totals.kcal)} kcal</div>
    <div class="kcal-label">Total for the day</div>
    <div class="macro-row">
      <div class="macro-pill"><div class="val">${round(totals.protein)}g</div><div class="lbl">Protein</div></div>
      <div class="macro-pill"><div class="val">${round(totals.fat)}g</div><div class="lbl">Fat</div></div>
      <div class="macro-pill"><div class="val">${round(totals.carbs)}g</div><div class="lbl">Carbs</div></div>
    </div>
  `;
}

function renderMeals() {
  mealsEl.innerHTML = '';
  for (const meal of kMealTypes) {
    const mealEntries = state.entries.filter((e) => e.mealType === meal);
    const mealKcal = mealEntries.reduce((sum, e) => sum + (e.calories * e.gramsConsumed / 100), 0);

    const section = document.createElement('div');
    section.className = 'meal-section';

    const header = document.createElement('div');
    header.className = 'meal-header';
    header.innerHTML = `
      <div class="name">${meal}</div>
      <div class="meta">
        ${mealEntries.length ? `<div class="kcal-sum">${round(mealKcal)} kcal</div>` : ''}
        <button class="add-btn" aria-label="Add to ${meal}">+</button>
      </div>
    `;
    header.querySelector('.add-btn').addEventListener('click', () => openSearchSheet(meal));
    section.appendChild(header);

    for (const entry of mealEntries) {
      const row = document.createElement('div');
      row.className = 'entry-row';
      const kcal = round(entry.calories * entry.gramsConsumed / 100);
      row.innerHTML = `
        <div style="min-width:0;">
          <div class="food-name">${escapeHtml(entry.foodName)}</div>
          <div class="food-grams">${round(entry.gramsConsumed)}g</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="food-kcal">${kcal} kcal</div>
          <button class="delete-btn" aria-label="Delete entry">✕</button>
        </div>
      `;
      row.querySelector('.delete-btn').addEventListener('click', async () => {
        await Store.deleteLogEntry(entry.id);
        await loadEntries();
      });
      section.appendChild(row);
    }

    mealsEl.appendChild(section);
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function loadEntries() {
  state.entries = await Store.getLogEntriesForDay(state.selectedDay);
  renderTotals();
  renderMeals();
}

function changeDay(deltaDays) {
  const d = new Date(state.selectedDay);
  d.setDate(d.getDate() + deltaDays);
  state.selectedDay = d;
  renderDayBar();
  loadEntries();
}

/* ---------------- Search sheet ---------------- */

const searchSheet = $('#searchSheet');
const searchBackdrop = $('#searchBackdrop');
const searchInput = $('#searchInput');
const searchResults = $('#searchResults');
const searchMealTitle = $('#searchMealTitle');

let searchDebounce = null;

function openSearchSheet(mealType) {
  state.activeMealForSearch = mealType;
  searchMealTitle.textContent = `Add to ${mealType}`;
  searchInput.value = '';
  searchResults.innerHTML = '<div class="search-hint">Search the Australian Food Composition Database, or your own foods.</div>';
  openSheet(searchSheet, searchBackdrop);
  setTimeout(() => searchInput.focus(), 150);
}

searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  const q = searchInput.value;
  if (q.trim().length < 2) {
    searchResults.innerHTML = '<div class="search-hint">Search the Australian Food Composition Database, or your own foods.</div>';
    return;
  }
  searchDebounce = setTimeout(async () => {
    const results = await Foods.search(q);
    renderSearchResults(results, q);
  }, 200);
});

function renderSearchResults(results, query) {
  if (!results.length) {
    searchResults.innerHTML = `<div class="search-hint">No matches for "${escapeHtml(query)}". Add it as a new food instead.</div>`;
    return;
  }
  searchResults.innerHTML = '';
  for (const food of results) {
    const row = document.createElement('div');
    row.className = 'result-row';
    row.innerHTML = `
      <div>
        <div class="rname">${escapeHtml(food.name)}</div>
        <div class="rmeta">${round(food.calories)} kcal · P${round(food.proteinG)} F${round(food.fatG)} C${round(food.carbsG)} /100g</div>
      </div>
      ${food.isCustom ? '<div class="custom-tag">MINE</div>' : ''}
    `;
    row.addEventListener('click', () => {
      closeSheet(searchSheet, searchBackdrop);
      openLogSheet(food);
    });
    searchResults.appendChild(row);
  }
}

$('#newFoodBtn').addEventListener('click', () => {
  closeSheet(searchSheet, searchBackdrop);
  openAddFoodSheet();
});

$('#searchCloseBtn').addEventListener('click', () => closeSheet(searchSheet, searchBackdrop));
searchBackdrop.addEventListener('click', () => closeSheet(searchSheet, searchBackdrop));

/* ---------------- Log quantity sheet ---------------- */

const logSheet = $('#logSheet');
const logBackdrop = $('#logBackdrop');
const logFoodTitle = $('#logFoodTitle');
const gramsInput = $('#gramsInput');
const gramChips = $('#gramChips');
const logPreview = $('#logPreview');
const confirmLogBtn = $('#confirmLogBtn');

function openLogSheet(food) {
  state.activeFoodForLog = food;
  logFoodTitle.textContent = food.name;
  gramsInput.value = '100';
  updateLogPreview();
  openSheet(logSheet, logBackdrop);
}

function updateLogPreview() {
  const grams = parseFloat(gramsInput.value) || 0;
  const food = state.activeFoodForLog;
  if (!food) return;
  const factor = grams / 100;
  const kcal = round(food.calories * factor);
  const p = round(food.proteinG * factor);
  const f = round(food.fatG * factor);
  const c = round(food.carbsG * factor);
  logPreview.innerHTML = `
    <div class="kcal">${kcal} kcal</div>
    <div class="macros">Protein ${p}g · Fat ${f}g · Carbs ${c}g</div>
  `;
  confirmLogBtn.disabled = grams <= 0;
}

gramsInput.addEventListener('input', updateLogPreview);

gramChips.addEventListener('click', (e) => {
  if (e.target.classList.contains('chip')) {
    gramsInput.value = e.target.dataset.grams;
    updateLogPreview();
  }
});

confirmLogBtn.addEventListener('click', async () => {
  const food = state.activeFoodForLog;
  const grams = parseFloat(gramsInput.value) || 0;
  if (!food || grams <= 0) return;

  const now = new Date();
  const loggedAt = new Date(state.selectedDay);
  loggedAt.setHours(now.getHours(), now.getMinutes(), now.getSeconds());

  await Store.addLogEntry({
    foodId: String(food.id),
    foodIsCustom: food.isCustom,
    foodName: food.name,
    gramsConsumed: grams,
    loggedAt: loggedAt.toISOString(),
    dayKey: dayKey(state.selectedDay),
    mealType: state.activeMealForSearch,
    calories: food.calories,
    proteinG: food.proteinG,
    fatG: food.fatG,
    carbsG: food.carbsG,
  });

  closeSheet(logSheet, logBackdrop);
  await loadEntries();
});

$('#logCloseBtn').addEventListener('click', () => closeSheet(logSheet, logBackdrop));
logBackdrop.addEventListener('click', () => closeSheet(logSheet, logBackdrop));

/* ---------------- Add custom food sheet ---------------- */

const addFoodSheet = $('#addFoodSheet');
const addFoodBackdrop = $('#addFoodBackdrop');
const addFoodForm = $('#addFoodForm');

function openAddFoodSheet() {
  addFoodForm.reset();
  openSheet(addFoodSheet, addFoodBackdrop);
}

$('#addFoodCloseBtn').addEventListener('click', () => closeSheet(addFoodSheet, addFoodBackdrop));
addFoodBackdrop.addEventListener('click', () => closeSheet(addFoodSheet, addFoodBackdrop));

addFoodForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(addFoodForm);
  const num = (key) => parseFloat(fd.get(key)) || 0;

  const newFood = {
    name: (fd.get('name') || '').toString().trim(),
    calories: num('calories'),
    proteinG: num('protein'),
    fatG: num('fat'),
    satFatG: num('satfat'),
    carbsG: num('carbs'),
    sugarsG: num('sugars'),
    fibreG: num('fibre'),
    sodiumMg: num('sodium'),
    barcode: (fd.get('barcode') || '').toString().trim() || null,
  };

  if (!newFood.name) return;

  const id = await Store.addCustomFood(newFood);
  closeSheet(addFoodSheet, addFoodBackdrop);

  const food = { ...newFood, id, isCustom: true };
  openLogSheet(food);
});

/* ---------------- Sheet helpers ---------------- */

function openSheet(sheetEl, backdropEl) {
  backdropEl.classList.add('open');
  requestAnimationFrame(() => sheetEl.classList.add('open'));
}
function closeSheet(sheetEl, backdropEl) {
  sheetEl.classList.remove('open');
  setTimeout(() => backdropEl.classList.remove('open'), 200);
}

/* ---------------- Nav ---------------- */

$('#prevDayBtn').addEventListener('click', () => changeDay(-1));
$('#nextDayBtn').addEventListener('click', () => changeDay(1));

/* ---------------- Init ---------------- */

async function init() {
  renderDayBar();
  await loadEntries();
  Foods.loadAfcd(); // warm the cache in the background

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
}

init();

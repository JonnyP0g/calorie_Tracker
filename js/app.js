/* ---------------- State ---------------- */

const state = {
  selectedDay: new Date(),
  entries: [],
  activeMealForSearch: null,
  activeFoodForLog: null,
  editingEntryId: null,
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

  const goals = Goals.get();

  const kcalLine = goals.calories
    ? `${round(totals.kcal)} <span class="of-goal">/ ${round(goals.calories)} kcal</span>`
    : `${round(totals.kcal)} kcal`;

  const macroCell = (cls, label, value, goal) => `
    <div class="macro-circle ${cls}">
      <div class="val">${round(value)}${goal ? `<span class="of-goal">/${round(goal)}</span>` : ''}</div>
      <div class="lbl">${label}</div>
    </div>
  `;

  totalsEl.innerHTML = `
    <div class="kcal">${kcalLine}</div>
    <div class="kcal-label">Total for the day</div>
    <div class="macro-row">
      ${macroCell('protein', 'Protein', totals.protein, goals.protein)}
      ${macroCell('fat', 'Fat', totals.fat, goals.fat)}
      ${macroCell('carbs', 'Carbs', totals.carbs, goals.carbs)}
    </div>
    ${renderMacroDonut(totals)}
  `;
}

/** Small SVG donut showing each macro's share of the day's calories
 * (protein/carbs = 4 kcal/g, fat = 9 kcal/g). */
function renderMacroDonut(totals) {
  const pKcal = totals.protein * 4;
  const cKcal = totals.carbs * 4;
  const fKcal = totals.fat * 9;
  const sum = pKcal + cKcal + fKcal;
  if (sum <= 0) return '';

  const colors = { protein: 'var(--protein-color)', carbs: 'var(--carb-color)', fat: 'var(--fat-color)' };
  const segments = [
    { key: 'protein', label: 'Protein', kcal: pKcal },
    { key: 'carbs', label: 'Carbs', kcal: cKcal },
    { key: 'fat', label: 'Fat', kcal: fKcal },
  ];

  const r = 30;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const arcs = segments.map((s) => {
    const frac = s.kcal / sum;
    const dash = frac * circumference;
    const circle = `<circle cx="40" cy="40" r="${r}" fill="none" stroke="${colors[s.key]}" stroke-width="12"
      stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 40 40)" />`;
    offset += dash;
    return circle;
  }).join('');

  const legend = segments.map((s) => `
    <div class="donut-legend-item">
      <span class="donut-legend-dot" style="background:${colors[s.key]}"></span>
      ${s.label} ${round((s.kcal / sum) * 100)}%
    </div>
  `).join('');

  return `
    <div class="donut-row">
      <svg viewBox="0 0 80 80" width="80" height="80">${arcs}</svg>
      <div class="donut-legend">${legend}</div>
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
        ${mealEntries.length ? `<button class="menu-btn" aria-label="More options">⋯</button>` : ''}
        <button class="add-btn" aria-label="Add to ${meal}">+</button>
      </div>
    `;
    header.querySelector('.add-btn').addEventListener('click', () => openSearchSheet(meal));
    const menuBtn = header.querySelector('.menu-btn');
    if (menuBtn) menuBtn.addEventListener('click', () => openSaveTemplateSheet(meal, mealEntries));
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
      row.querySelector('.delete-btn').addEventListener('click', async (ev) => {
        ev.stopPropagation();
        await Store.deleteLogEntry(entry.id);
        await loadEntries();
      });
      row.addEventListener('click', () => openEditLogSheet(entry));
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
  renderRecentFoods();
  openSheet(searchSheet, searchBackdrop);
  setTimeout(() => searchInput.focus(), 150);
}

async function renderRecentFoods() {
  const recent = await Store.getRecentFoods(8);
  if (!recent.length) {
    searchResults.innerHTML = '<div class="search-hint">Search your own foods, 43,000+ common branded foods, or USDA for raw ingredients and typical dishes.</div>';
    return;
  }

  searchResults.innerHTML = '';
  const header = document.createElement('div');
  header.className = 'result-section-header';
  header.textContent = 'Recent';
  searchResults.appendChild(header);

  for (const entry of recent) {
    const row = document.createElement('div');
    row.className = 'result-row';
    row.innerHTML = `
      <div>
        <div class="rname">${escapeHtml(entry.foodName)}</div>
        <div class="rmeta">${round(entry.calories)} kcal · P${round(entry.proteinG)} F${round(entry.fatG)} C${round(entry.carbsG)} /100g</div>
      </div>
    `;
    row.addEventListener('click', () => {
      closeSheet(searchSheet, searchBackdrop);
      openLogSheet({
        id: entry.foodId,
        name: entry.foodName,
        calories: entry.calories,
        proteinG: entry.proteinG,
        fatG: entry.fatG,
        carbsG: entry.carbsG,
        satFatG: 0, sugarsG: 0, fibreG: 0, sodiumMg: 0,
        isCustom: entry.foodIsCustom,
        defaultServingG: entry.gramsConsumed,
      });
    });
    searchResults.appendChild(row);
  }
}

searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  const q = searchInput.value;
  if (q.trim().length < 2) {
    renderRecentFoods();
    return;
  }
  searchDebounce = setTimeout(async () => {
    // Local results (your own custom foods) are instant — show them right away.
    const local = await Foods.searchLocal(q);
    renderSearchGroups(local, {}, q, true);

    // Online sources (Open Food Facts + USDA) take longer — append once ready.
    const external = await Foods.searchExternal(q);
    renderSearchGroups(local, external, q, false);
  }, 250);
});

function renderSearchGroups(local, external, query, loadingExternal) {
  const groups = [
    { label: 'Your foods', items: local.custom || [] },
    { label: 'Common foods', items: local.common || [] },
    { label: 'USDA', items: external.usda || [] },
  ].filter((g) => g.items.length);

  if (!groups.length && !loadingExternal) {
    searchResults.innerHTML = `<div class="search-hint">No matches for "${escapeHtml(query)}". Add it as a new food instead.</div>`;
    return;
  }

  searchResults.innerHTML = '';
  for (const group of groups) {
    const header = document.createElement('div');
    header.className = 'result-section-header';
    header.textContent = group.label;
    searchResults.appendChild(header);

    for (const food of group.items) {
      const row = document.createElement('div');
      row.className = 'result-row';
      row.innerHTML = `
        <div>
          <div class="rname">${escapeHtml(food.name)}</div>
          <div class="rmeta">${round(food.calories)} kcal · P${round(food.proteinG)} F${round(food.fatG)} C${round(food.carbsG)} /100g</div>
        </div>
        <div class="source-tag source-${(food.source || '').replace(/[^A-Za-z]/g, '')}">${food.source || ''}</div>
      `;
      row.addEventListener('click', () => selectSearchResult(food));
      searchResults.appendChild(row);
    }
  }

  if (loadingExternal) {
    const loadingRow = document.createElement('div');
    loadingRow.className = 'search-hint';
    loadingRow.textContent = 'Checking USDA for more results…';
    searchResults.appendChild(loadingRow);
  }
}

/** Local (custom) results log directly. External results (OFF/USDA) get
 * saved into customFoods first so they're cached offline for next time,
 * matching the barcode-scan flow. */
async function selectSearchResult(food) {
  closeSheet(searchSheet, searchBackdrop);

  if (food.isCustom || food.source === 'COMMON') {
    openLogSheet(food);
    return;
  }

  const id = await Store.addCustomFood({
    name: food.name,
    calories: food.calories,
    proteinG: food.proteinG,
    fatG: food.fatG,
    satFatG: food.satFatG,
    carbsG: food.carbsG,
    sugarsG: food.sugarsG,
    fibreG: food.fibreG,
    sodiumMg: food.sodiumMg,
    barcode: food.barcode || null,
    defaultServingG: food.defaultServingG || null,
  });
  openLogSheet({ ...food, id, isCustom: true });
}

$('#newFoodBtn').addEventListener('click', () => {
  const name = searchInput.value.trim();
  closeSheet(searchSheet, searchBackdrop);
  openAddFoodSheet({ name });
});

$('#scanBtn').addEventListener('click', () => {
  closeSheet(searchSheet, searchBackdrop);
  Scanner.open(handleScannedBarcode);
});

$('#scannerCloseBtn').addEventListener('click', () => Scanner.close());

async function handleScannedBarcode(barcode) {
  const food = await Scanner.lookup(barcode);
  if (food) {
    openLogSheet(food);
  } else {
    openAddFoodSheet({ barcode });
  }
}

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

function openLogSheet(food, opts = {}) {
  state.activeFoodForLog = food;
  state.editingEntryId = opts.editEntryId || null;
  logFoodTitle.textContent = state.editingEntryId ? `Edit: ${food.name}` : food.name;
  gramsInput.value = opts.initialGrams || food.defaultServingG || 100;
  renderGramChips(food);
  updateLogPreview();
  confirmLogBtn.textContent = state.editingEntryId ? 'Save changes' : 'Add to log';
  openSheet(logSheet, logBackdrop);
}

/** Opens the log sheet pre-filled with an existing entry's quantity, so
 * tapping a logged item lets you correct the amount instead of only
 * being able to delete and re-add it. */
function openEditLogSheet(entry) {
  const food = {
    id: entry.foodId,
    name: entry.foodName,
    calories: entry.calories,
    proteinG: entry.proteinG,
    fatG: entry.fatG,
    carbsG: entry.carbsG,
    satFatG: 0, sugarsG: 0, fibreG: 0, sodiumMg: 0,
    isCustom: entry.foodIsCustom,
  };
  openLogSheet(food, { editEntryId: entry.id, initialGrams: entry.gramsConsumed });
}

function renderGramChips(food) {
  const standard = [50, 100, 150, 200, 250];
  const chips = food.defaultServingG && !standard.includes(food.defaultServingG)
    ? [food.defaultServingG, ...standard]
    : standard;

  gramChips.innerHTML = chips
    .map((g) => {
      const isTypical = g === food.defaultServingG;
      return `<div class="chip${isTypical ? ' chip-typical' : ''}" data-grams="${g}">${g}g${isTypical ? ' · typical' : ''}</div>`;
    })
    .join('');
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
    <div class="macros"><span class="m-protein">P ${p}g</span> · <span class="m-fat">F ${f}g</span> · <span class="m-carbs">C ${c}g</span></div>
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

  if (state.editingEntryId) {
    await Store.updateLogEntryGrams(state.editingEntryId, grams);
    state.editingEntryId = null;
    closeSheet(logSheet, logBackdrop);
    await loadEntries();
    return;
  }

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

$('#logCloseBtn').addEventListener('click', () => {
  state.editingEntryId = null;
  closeSheet(logSheet, logBackdrop);
});
logBackdrop.addEventListener('click', () => {
  state.editingEntryId = null;
  closeSheet(logSheet, logBackdrop);
});

/* ---------------- Add custom food sheet ---------------- */

const addFoodSheet = $('#addFoodSheet');
const addFoodBackdrop = $('#addFoodBackdrop');
const addFoodForm = $('#addFoodForm');

function openAddFoodSheet({ barcode, name } = {}) {
  addFoodForm.reset();
  $('#ocrHint').style.display = 'none';
  if (barcode) addFoodForm.querySelector('#f_barcode').value = barcode;
  if (name) addFoodForm.querySelector('#f_name').value = name;
  openSheet(addFoodSheet, addFoodBackdrop);
}

$('#scanBarcodeForFormBtn').addEventListener('click', () => {
  Scanner.open((barcode) => {
    $('#f_barcode').value = barcode;
  });
});

$('#scanLabelBtn').addEventListener('click', () => {
  OCR.open((parsed) => {
    const fields = { calories: '#f_calories', protein: '#f_protein', fat: '#f_fat', satFat: '#f_satfat', carbs: '#f_carbs', sugars: '#f_sugars', fibre: '#f_fibre', sodium: '#f_sodium' };
    let anyFound = false;
    for (const [key, sel] of Object.entries(fields)) {
      if (parsed[key] != null) {
        $(sel).value = parsed[key];
        anyFound = true;
      }
    }

    const ocrHint = $('#ocrHint');
    if (!anyFound) {
      ocrHint.textContent = "Couldn't read any values from that photo — try again with better lighting, or fill in manually.";
    } else {
      ocrHint.textContent = parsed.note || 'Auto-filled from photo — please check these numbers before saving.';
    }
    ocrHint.style.display = 'block';
  });
});
$('#ocrCloseBtn').addEventListener('click', () => OCR.close());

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
    defaultServingG: num('serving') || null,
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

/* ---------------- Calendar sheet ---------------- */

const calendarSheet = $('#calendarSheet');
const calendarBackdrop = $('#calendarBackdrop');
const calGrid = $('#calGrid');
const calMonthLabel = $('#calMonthLabel');

// The month currently shown in the calendar grid, independent of state.selectedDay
// until the user taps a day.
let calViewMonth = new Date(state.selectedDay.getFullYear(), state.selectedDay.getMonth(), 1);

async function openCalendarSheet() {
  calViewMonth = new Date(state.selectedDay.getFullYear(), state.selectedDay.getMonth(), 1);
  await renderCalendar();
  openSheet(calendarSheet, calendarBackdrop);
}

async function renderCalendar() {
  const year = calViewMonth.getFullYear();
  const month = calViewMonth.getMonth();

  calMonthLabel.textContent = calViewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  // Build a day -> total kcal map for every entry, filtered down to this month.
  const allEntries = await Store.getAllLogEntries();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const totalsByDay = {};
  for (const e of allEntries) {
    if (!e.dayKey || !e.dayKey.startsWith(monthPrefix)) continue;
    const factor = e.gramsConsumed / 100;
    totalsByDay[e.dayKey] = (totalsByDay[e.dayKey] || 0) + e.calories * factor;
  }

  const goalCalories = Goals.get().calories;
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  calGrid.innerHTML = '';

  for (let i = 0; i < startWeekday; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-day empty';
    calGrid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const thisDate = new Date(year, month, d);
    const key = dayKey(thisDate);
    const kcal = totalsByDay[key];
    const status = kcal !== undefined ? calorieStatus(kcal, goalCalories) : null;

    const cell = document.createElement('div');
    cell.className = 'cal-day';
    if (kcal !== undefined) {
      cell.classList.add(status ? `status-${status}` : 'has-entries');
    }
    if (isToday(thisDate)) cell.classList.add('is-today');
    if (dayKey(thisDate) === dayKey(state.selectedDay)) cell.classList.add('is-selected');

    cell.innerHTML = `
      <div class="cal-day-num">${d}</div>
      ${kcal !== undefined ? `<div class="cal-day-kcal">${round(kcal)}</div>` : ''}
    `;

    cell.addEventListener('click', () => {
      state.selectedDay = thisDate;
      renderDayBar();
      loadEntries();
      closeSheet(calendarSheet, calendarBackdrop);
    });

    calGrid.appendChild(cell);
  }

  renderCalendarLegend(goalCalories);
}

function renderCalendarLegend(goalCalories) {
  const legend = $('#calLegendText');
  if (!legend) return;
  legend.textContent = goalCalories
    ? 'Green = within 100 kcal of goal · blue = well under · red = over. Tap a day to jump to its log.'
    : 'Set a calorie goal in Settings to see colour-coded days. Tap a day to jump to its log.';
}

$('#calPrevMonthBtn').addEventListener('click', () => {
  calViewMonth = new Date(calViewMonth.getFullYear(), calViewMonth.getMonth() - 1, 1);
  renderCalendar();
});
$('#calNextMonthBtn').addEventListener('click', () => {
  calViewMonth = new Date(calViewMonth.getFullYear(), calViewMonth.getMonth() + 1, 1);
  renderCalendar();
});
$('#calendarCloseBtn').addEventListener('click', () => closeSheet(calendarSheet, calendarBackdrop));
calendarBackdrop.addEventListener('click', () => closeSheet(calendarSheet, calendarBackdrop));

/* ---------------- Goals ---------------- */

const GOALS_STORAGE = 'dailyGoals';

const Goals = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(GOALS_STORAGE)) || {};
    } catch (e) {
      return {};
    }
  },
  set(goals) {
    localStorage.setItem(GOALS_STORAGE, JSON.stringify(goals));
  },
};

/** under / ontarget / over, or null if no calorie goal is set. */
function calorieStatus(totalKcal, goalKcal) {
  if (!goalKcal) return null;
  const diff = totalKcal - goalKcal;
  if (diff > 100) return 'over';
  if (diff < -100) return 'under';
  return 'ontarget';
}

/* ---------------- Settings sheet ---------------- */

const settingsSheet = $('#settingsSheet');
const settingsBackdrop = $('#settingsBackdrop');
const usdaKeyInput = $('#usdaKeyInput');
const goalCaloriesInput = $('#goalCalories');
const goalProteinInput = $('#goalProtein');
const goalFatInput = $('#goalFat');
const goalCarbsInput = $('#goalCarbs');

$('#openSettingsBtn').addEventListener('click', () => {
  usdaKeyInput.value = Foods.hasCustomUsdaKey() ? Foods.getUsdaApiKey() : '';
  const goals = Goals.get();
  goalCaloriesInput.value = goals.calories || '';
  goalProteinInput.value = goals.protein || '';
  goalFatInput.value = goals.fat || '';
  goalCarbsInput.value = goals.carbs || '';
  openSheet(settingsSheet, settingsBackdrop);
});
$('#settingsCloseBtn').addEventListener('click', () => closeSheet(settingsSheet, settingsBackdrop));
settingsBackdrop.addEventListener('click', () => closeSheet(settingsSheet, settingsBackdrop));
$('#saveSettingsBtn').addEventListener('click', async () => {
  Foods.setUsdaApiKey(usdaKeyInput.value);
  Goals.set({
    calories: parseFloat(goalCaloriesInput.value) || null,
    protein: parseFloat(goalProteinInput.value) || null,
    fat: parseFloat(goalFatInput.value) || null,
    carbs: parseFloat(goalCarbsInput.value) || null,
  });
  closeSheet(settingsSheet, settingsBackdrop);
  renderTotals();
});

/* ---------------- Templates ---------------- */

const saveTemplateSheet = $('#saveTemplateSheet');
const saveTemplateBackdrop = $('#saveTemplateBackdrop');
const templateNameInput = $('#templateNameInput');
let pendingTemplateItems = null;

function openSaveTemplateSheet(mealName, mealEntries) {
  pendingTemplateItems = mealEntries.map((e) => ({
    foodId: e.foodId,
    foodIsCustom: e.foodIsCustom,
    foodName: e.foodName,
    gramsConsumed: e.gramsConsumed,
    mealType: e.mealType,
    calories: e.calories,
    proteinG: e.proteinG,
    fatG: e.fatG,
    carbsG: e.carbsG,
  }));
  templateNameInput.value = mealName;
  openSheet(saveTemplateSheet, saveTemplateBackdrop);
  setTimeout(() => templateNameInput.focus(), 150);
}

$('#saveTemplateCloseBtn').addEventListener('click', () => closeSheet(saveTemplateSheet, saveTemplateBackdrop));
saveTemplateBackdrop.addEventListener('click', () => closeSheet(saveTemplateSheet, saveTemplateBackdrop));
$('#confirmSaveTemplateBtn').addEventListener('click', async () => {
  const name = templateNameInput.value.trim();
  if (!name || !pendingTemplateItems || !pendingTemplateItems.length) return;
  await Store.addTemplate(name, pendingTemplateItems);
  pendingTemplateItems = null;
  closeSheet(saveTemplateSheet, saveTemplateBackdrop);
});

const templatesSheet = $('#templatesSheet');
const templatesBackdrop = $('#templatesBackdrop');
const templatesList = $('#templatesList');

async function openTemplatesSheet() {
  closeSheet(settingsSheet, settingsBackdrop);
  await renderTemplatesList();
  openSheet(templatesSheet, templatesBackdrop);
}

async function renderTemplatesList() {
  const templates = await Store.allTemplates();
  if (!templates.length) {
    templatesList.innerHTML = '<div class="search-hint">No saved templates yet.</div>';
    return;
  }
  templatesList.innerHTML = '';
  for (const t of templates) {
    const totalKcal = t.items.reduce((sum, i) => sum + (i.calories * i.gramsConsumed / 100), 0);
    const row = document.createElement('div');
    row.className = 'template-row';
    row.innerHTML = `
      <div>
        <div class="tname">${escapeHtml(t.name)}</div>
        <div class="tmeta">${t.items.length} item${t.items.length === 1 ? '' : 's'} · ${round(totalKcal)} kcal</div>
      </div>
      <div class="tactions">
        <button class="apply-btn">Add to today</button>
        <button class="delete-btn">Delete</button>
      </div>
    `;
    row.querySelector('.apply-btn').addEventListener('click', () => applyTemplate(t));
    row.querySelector('.delete-btn').addEventListener('click', async () => {
      await Store.deleteTemplate(t.id);
      renderTemplatesList();
    });
    templatesList.appendChild(row);
  }
}

async function applyTemplate(template) {
  const now = new Date();
  for (const item of template.items) {
    const loggedAt = new Date(state.selectedDay);
    loggedAt.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
    await Store.addLogEntry({
      foodId: String(item.foodId),
      foodIsCustom: item.foodIsCustom,
      foodName: item.foodName,
      gramsConsumed: item.gramsConsumed,
      loggedAt: loggedAt.toISOString(),
      dayKey: dayKey(state.selectedDay),
      mealType: item.mealType,
      calories: item.calories,
      proteinG: item.proteinG,
      fatG: item.fatG,
      carbsG: item.carbsG,
    });
  }
  closeSheet(templatesSheet, templatesBackdrop);
  await loadEntries();
}

$('#openTemplatesBtn').addEventListener('click', openTemplatesSheet);
$('#templatesCloseBtn').addEventListener('click', () => closeSheet(templatesSheet, templatesBackdrop));
templatesBackdrop.addEventListener('click', () => closeSheet(templatesSheet, templatesBackdrop));

/* ---------------- Weight tracking ---------------- */

const weightSheet = $('#weightSheet');
const weightBackdrop = $('#weightBackdrop');
const weightInput = $('#weightInput');
const weightChartContainer = $('#weightChartContainer');

async function openWeightSheet() {
  closeSheet(settingsSheet, settingsBackdrop);
  const entries = await Store.getAllWeightEntries();
  const todayKey = dayKey(new Date());
  const todayEntry = entries.find((e) => e.dayKey === todayKey);
  weightInput.value = todayEntry ? todayEntry.weightKg : '';
  renderWeightChart(entries);
  openSheet(weightSheet, weightBackdrop);
}

function renderWeightChart(entries) {
  if (entries.length < 2) {
    weightChartContainer.innerHTML = '<div class="weight-empty">Log your weight on at least two different days to see a trend line.</div>';
    return;
  }

  const width = 320;
  const height = 160;
  const padding = 24;
  const weights = entries.map((e) => e.weightKg);
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  const range = max - min || 1;

  const points = entries.map((e, i) => {
    const x = padding + (i / (entries.length - 1)) * (width - padding * 2);
    const y = height - padding - ((e.weightKg - min) / range) * (height - padding * 2);
    return `${x},${y}`;
  });

  const first = entries[0];
  const last = entries[entries.length - 1];
  const delta = last.weightKg - first.weightKg;
  const deltaLabel = `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}kg since ${first.dayKey}`;

  weightChartContainer.innerHTML = `
    <svg class="weight-chart-svg" viewBox="0 0 ${width} ${height}">
      <polyline points="${points.join(' ')}" fill="none" stroke="var(--forest)" stroke-width="2.5" />
      ${points.map((p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="3" fill="var(--forest)" />`).join('')}
    </svg>
    <div class="hint-text" style="text-align:center;">${escapeHtml(deltaLabel)} · latest ${last.weightKg}kg</div>
  `;
}

$('#openWeightBtn').addEventListener('click', openWeightSheet);
$('#weightCloseBtn').addEventListener('click', () => closeSheet(weightSheet, weightBackdrop));
weightBackdrop.addEventListener('click', () => closeSheet(weightSheet, weightBackdrop));
$('#saveWeightBtn').addEventListener('click', async () => {
  const kg = parseFloat(weightInput.value);
  if (!kg || kg <= 0) return;
  await Store.setWeightForDay(new Date(), kg);
  const entries = await Store.getAllWeightEntries();
  renderWeightChart(entries);
});

/* ---------------- Theme ---------------- */

const THEME_STORAGE = 'themePref';

function applyTheme(pref) {
  if (pref === 'dark' || pref === 'light') {
    document.documentElement.dataset.theme = pref;
  } else {
    delete document.documentElement.dataset.theme;
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (prefersDark) document.documentElement.dataset.theme = 'dark';
  }
}

function initTheme() {
  const pref = localStorage.getItem(THEME_STORAGE) || 'auto';
  applyTheme(pref);
  const themeSelect = $('#themeSelect');
  if (themeSelect) themeSelect.value = pref;
}

$('#themeSelect').addEventListener('change', (e) => {
  localStorage.setItem(THEME_STORAGE, e.target.value);
  applyTheme(e.target.value);
});

/* ---------------- Nav ---------------- */

$('#prevDayBtn').addEventListener('click', () => changeDay(-1));
$('#nextDayBtn').addEventListener('click', () => changeDay(1));
$('#openCalendarBtn').addEventListener('click', openCalendarSheet);
$('#dayLabelBtn').addEventListener('click', openCalendarSheet);

/* ---------------- Init ---------------- */

async function init() {
  initTheme();
  renderDayBar();
  await loadEntries();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
}

init();

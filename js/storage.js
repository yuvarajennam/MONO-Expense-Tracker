/**
 * MONO — Structured LocalStorage Persistence (Stage 02)
 * Stores all user data in a single versioned JSON document under STORAGE_KEY.
 * Handles missing or corrupted storage gracefully and broadcasts live change events.
 */

export const STORAGE_KEY = 'mono_stage02_store_v1';
const LEGACY_PREFS_KEY = 'mono_stage01_ui_prefs';
export const SCHEMA_VERSION = 1;

export const DEFAULT_PREFERENCES = {
  theme: 'charcoal',
  currency: 'INR',
  weeklyDigest: true,
  budgetAlerts: true,
  biometricLock: false,
};

export const DEFAULT_CATEGORIES = [
  // Expense categories
  { id: 'cat-housing', name: 'Housing Bills', type: 'expense', icon: 'home', color: '#93b8f0', isDefault: true },
  { id: 'cat-dining', name: 'Food Dining', type: 'expense', icon: 'utensils', color: '#e6c687', isDefault: true },
  { id: 'cat-transport', name: 'Travel Transit', type: 'expense', icon: 'car', color: '#b7a8f2', isDefault: true },
  { id: 'cat-shopping', name: 'Shopping Gear', type: 'expense', icon: 'shopping-bag', color: '#f28d82', isDefault: true },
  { id: 'cat-wellness', name: 'Bills Wellness', type: 'expense', icon: 'zap', color: '#66d9a0', isDefault: true },
  // Income categories
  { id: 'cat-salary', name: 'Monthly Salary', type: 'income', icon: 'briefcase', color: '#66d9a0', isDefault: true },
  { id: 'cat-freelance', name: 'Freelance Work', type: 'income', icon: 'sparkles', color: '#93b8f0', isDefault: true },
  { id: 'cat-dividends', name: 'Returns Interest', type: 'income', icon: 'trending-up', color: '#e6c687', isDefault: true },
];

export function buildSeedTransactions() {
  const now = new Date();
  const fmt = (daysAgo) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };
  const iso = (daysAgo) => new Date(now.getTime() - daysAgo * 86400000).toISOString();

  return [
    {
      id: 'tx-seed-01',
      title: 'Monthly Salary Deposit',
      amountPaise: 9500000, // ₹95,000.00
      type: 'income',
      categoryId: 'cat-salary',
      date: fmt(3),
      time: '09:15',
      note: 'Sample starter payroll entry. Edit or delete anytime.',
      createdAt: iso(3),
      updatedAt: iso(3),
    },
    {
      id: 'tx-seed-02',
      title: 'Apartment Rent',
      amountPaise: 2400000, // ₹24,000.00
      type: 'expense',
      categoryId: 'cat-housing',
      date: fmt(4),
      time: '08:00',
      note: 'Monthly house rent (starter data).',
      createdAt: iso(4),
      updatedAt: iso(4),
    },
    {
      id: 'tx-seed-03',
      title: 'Fresh Market Groceries',
      amountPaise: 324050, // ₹3,240.50
      type: 'expense',
      categoryId: 'cat-dining',
      date: fmt(2),
      time: '18:30',
      note: 'Weekly groceries and produce.',
      createdAt: iso(2),
      updatedAt: iso(2),
    },
    {
      id: 'tx-seed-04',
      title: 'Design Consultation',
      amountPaise: 1850000, // ₹18,500.00
      type: 'income',
      categoryId: 'cat-freelance',
      date: fmt(6),
      time: '14:20',
      note: 'Freelance UI advisory invoice (starter data).',
      createdAt: iso(6),
      updatedAt: iso(6),
    },
    {
      id: 'tx-seed-05',
      title: 'Metro & Cab Rides',
      amountPaise: 118000, // ₹1,180.00
      type: 'expense',
      categoryId: 'cat-transport',
      date: fmt(1),
      time: '11:45',
      note: 'City commute passes and rides.',
      createdAt: iso(1),
      updatedAt: iso(1),
    },
    {
      id: 'tx-seed-06',
      title: 'Third Wave Coffee',
      amountPaise: 46000, // ₹460.00
      type: 'expense',
      categoryId: 'cat-dining',
      date: fmt(0),
      time: '10:05',
      note: 'Morning coffee & snack.',
      createdAt: iso(0),
      updatedAt: iso(0),
    },
    {
      id: 'tx-seed-07',
      title: 'Electricity & Broadband',
      amountPaise: 289000, // ₹2,890.00
      type: 'expense',
      categoryId: 'cat-wellness',
      date: fmt(5),
      time: '07:50',
      note: 'Monthly power and fiber bill.',
      createdAt: iso(5),
      updatedAt: iso(5),
    },
    {
      id: 'tx-seed-08',
      title: 'Desk Lamp & Accessories',
      amountPaise: 425000, // ₹4,250.00
      type: 'expense',
      categoryId: 'cat-shopping',
      date: fmt(12),
      time: '15:10',
      note: 'Workspace lighting upgrade.',
      createdAt: iso(12),
      updatedAt: iso(12),
    },
    {
      id: 'tx-seed-09',
      title: 'Quarterly Dividend',
      amountPaise: 620000, // ₹6,200.00
      type: 'income',
      categoryId: 'cat-dividends',
      date: fmt(18),
      time: '12:00',
      note: 'Index ETF distribution (starter data).',
      createdAt: iso(18),
      updatedAt: iso(18),
    },
    {
      id: 'tx-seed-10',
      title: 'Prior Month Salary',
      amountPaise: 9200000, // ₹92,000.00
      type: 'income',
      categoryId: 'cat-salary',
      date: fmt(33),
      time: '09:05',
      note: 'Previous month starter payroll entry.',
      createdAt: iso(33),
      updatedAt: iso(33),
    },
    {
      id: 'tx-seed-11',
      title: 'Prior Month Rent',
      amountPaise: 2400000, // ₹24,000.00
      type: 'expense',
      categoryId: 'cat-housing',
      date: fmt(34),
      time: '08:00',
      note: 'Previous month house rent.',
      createdAt: iso(34),
      updatedAt: iso(34),
    },
  ];
}

export const DEFAULT_GOALS = [
  {
    id: 'goal-emergency',
    title: 'Emergency Reserve',
    savedPaise: 18500000,  // ₹1,85,000
    targetPaise: 30000000, // ₹3,00,000
    targetDate: '2027-06',
    icon: 'shield-check',
    colorClass: 'progress__fill--income',
  },
  {
    id: 'goal-travel',
    title: 'Autumn Trip',
    savedPaise: 6200000,   // ₹62,000
    targetPaise: 12000000, // ₹1,20,000
    targetDate: '2027-10',
    icon: 'plane',
    colorClass: 'progress__fill--info',
  },
  {
    id: 'goal-studio',
    title: 'Workspace Upgrade',
    savedPaise: 2800000,  // ₹28,000
    targetPaise: 7500000, // ₹75,000
    targetDate: '2027-04',
    icon: 'laptop-minimal',
    colorClass: 'progress__fill--amber',
  },
];

function createDefaultStore() {
  // Preserve Stage 01 theme if the user previously picked one
  let legacyTheme = DEFAULT_PREFERENCES.theme;
  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_PREFS_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (['charcoal', 'graphite', 'obsidian'].includes(parsed?.theme)) {
        legacyTheme = parsed.theme;
      }
    }
  } catch {
    // Ignore invalid legacy data
  }

  return {
    version: SCHEMA_VERSION,
    initialized: true,
    openingBalancePaise: 14500000, // ₹1,45,000.00 starter opening balance
    plannedSavingsPaise: 2000000,  // ₹20,000.00 starter planned savings
    monthlyBudgetPaise: 5000000,   // ₹50,000.00 starter monthly budget
    commitments: [
      {
        id: 'com-seed-01',
        title: 'Internet & Mobile',
        amountPaise: 199900, // ₹1,999.00
        dueDate: new Date().toISOString().slice(0, 10),
        note: 'Upcoming recurring bill (editable)',
      },
      {
        id: 'com-seed-02',
        title: 'Health Insurance',
        amountPaise: 450000, // ₹4,500.00
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        note: 'Scheduled monthly premium (editable)',
      },
    ],
    transactions: buildSeedTransactions(),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    goals: DEFAULT_GOALS.map((g) => ({ ...g, contributions: [] })),
    preferences: { ...DEFAULT_PREFERENCES, theme: legacyTheme },
    updatedAt: new Date().toISOString(),
  };
}

function isValidTransaction(tx) {
  return (
    tx &&
    typeof tx === 'object' &&
    typeof tx.id === 'string' &&
    typeof tx.title === 'string' &&
    Number.isSafeInteger(tx.amountPaise) &&
    tx.amountPaise > 0 &&
    (tx.type === 'income' || tx.type === 'expense') &&
    typeof tx.categoryId === 'string' &&
    typeof tx.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(tx.date)
  );
}

function isValidCategory(cat) {
  return (
    cat &&
    typeof cat === 'object' &&
    typeof cat.id === 'string' &&
    typeof cat.name === 'string' &&
    cat.name.trim().length > 0 &&
    (cat.type === 'income' || cat.type === 'expense') &&
    typeof cat.icon === 'string' &&
    typeof cat.color === 'string'
  );
}

function isValidGoal(goal) {
  return (
    goal &&
    typeof goal === 'object' &&
    typeof goal.id === 'string' &&
    typeof goal.title === 'string' &&
    Number.isSafeInteger(goal.savedPaise) &&
    goal.savedPaise >= 0 &&
    Number.isSafeInteger(goal.targetPaise) &&
    goal.targetPaise > 0
  );
}

/**
 * Validates and sanitizes a parsed store object loaded from LocalStorage.
 */
function sanitizeStore(raw) {
  if (!raw || typeof raw !== 'object' || !raw.initialized) {
    return null;
  }

  const openingBalancePaise = Number.isSafeInteger(raw.openingBalancePaise)
    ? raw.openingBalancePaise
    : 0;

  const categories = Array.isArray(raw.categories)
    ? raw.categories.filter(isValidCategory)
    : DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  const safeCategories = categories.length > 0
    ? categories
    : DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  const transactions = Array.isArray(raw.transactions)
    ? raw.transactions.filter(isValidTransaction)
    : [];

  const goals = Array.isArray(raw.goals)
    ? raw.goals.filter(isValidGoal).map((g) => ({
        ...g,
        contributions: Array.isArray(g.contributions) ? g.contributions : [],
      }))
    : [];

  const plannedSavingsPaise = Number.isSafeInteger(raw.plannedSavingsPaise) && raw.plannedSavingsPaise >= 0
    ? raw.plannedSavingsPaise
    : 0;

  const monthlyBudgetPaise = Number.isSafeInteger(raw.monthlyBudgetPaise) && raw.monthlyBudgetPaise >= 0
    ? raw.monthlyBudgetPaise
    : 0;

  const commitments = Array.isArray(raw.commitments)
    ? raw.commitments.filter(
        (c) =>
          c &&
          typeof c === 'object' &&
          typeof c.id === 'string' &&
          typeof c.title === 'string' &&
          c.title.trim().length > 0 &&
          Number.isSafeInteger(c.amountPaise) &&
          c.amountPaise > 0
      )
    : [];

  const rawPrefs = raw.preferences && typeof raw.preferences === 'object' ? raw.preferences : {};
  const preferences = {
    theme: ['charcoal', 'graphite', 'obsidian'].includes(rawPrefs.theme)
      ? rawPrefs.theme
      : DEFAULT_PREFERENCES.theme,
    currency: ['INR', 'USD', 'EUR', 'GBP'].includes(rawPrefs.currency)
      ? rawPrefs.currency
      : DEFAULT_PREFERENCES.currency,
    weeklyDigest: typeof rawPrefs.weeklyDigest === 'boolean' ? rawPrefs.weeklyDigest : true,
    budgetAlerts: typeof rawPrefs.budgetAlerts === 'boolean' ? rawPrefs.budgetAlerts : true,
    biometricLock: typeof rawPrefs.biometricLock === 'boolean' ? rawPrefs.biometricLock : false,
  };

  return {
    version: SCHEMA_VERSION,
    initialized: true,
    openingBalancePaise,
    plannedSavingsPaise,
    monthlyBudgetPaise,
    commitments,
    transactions,
    categories: safeCategories,
    goals,
    preferences,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

let cachedStore = null;
let remoteSyncHandler = null;

/**
 * Registers a Cloud Firestore sync handler invoked whenever the local store mutates.
 */
export function setRemoteSyncHandler(handler) {
  remoteSyncHandler = typeof handler === 'function' ? handler : null;
}

/**
 * Replaces the active in-memory store with verified Cloud Firestore data
 * without triggering a redundant write-back to Firestore.
 */
export function hydrateFromRemote(remoteData) {
  const safe = {
    version: SCHEMA_VERSION,
    initialized: true,
    openingBalancePaise: Number.isSafeInteger(remoteData.openingBalancePaise) ? remoteData.openingBalancePaise : 0,
    plannedSavingsPaise: Number.isSafeInteger(remoteData.plannedSavingsPaise) ? remoteData.plannedSavingsPaise : 0,
    monthlyBudgetPaise: Number.isSafeInteger(remoteData.monthlyBudgetPaise) ? remoteData.monthlyBudgetPaise : 0,
    commitments: Array.isArray(remoteData.commitments) ? remoteData.commitments : [],
    transactions: Array.isArray(remoteData.transactions) ? remoteData.transactions : [],
    categories:
      Array.isArray(remoteData.categories) && remoteData.categories.length > 0
        ? remoteData.categories
        : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    goals: Array.isArray(remoteData.goals) ? remoteData.goals : [],
    preferences: { ...DEFAULT_PREFERENCES, ...(remoteData.preferences || {}) },
    updatedAt: new Date().toISOString(),
  };

  cachedStore = safe;
  window.dispatchEvent(new CustomEvent('mono:data-changed', { detail: { reason: 'cloud-hydrate' } }));
  return safe;
}

/**
 * Loads the persisted store from LocalStorage.
 * Recovers gracefully from missing or corrupted JSON data.
 */
export function loadStore() {
  if (cachedStore) return cachedStore;

  try {
    const rawStr = window.localStorage.getItem(STORAGE_KEY);
    if (!rawStr) {
      const fresh = createDefaultStore();
      saveStore(fresh, { silent: true });
      return fresh;
    }

    const parsed = JSON.parse(rawStr);
    const sanitized = sanitizeStore(parsed);
    if (!sanitized) {
      const recovered = createDefaultStore();
      saveStore(recovered, { silent: true });
      return recovered;
    }

    cachedStore = sanitized;
    return cachedStore;
  } catch {
    const recovered = createDefaultStore();
    saveStore(recovered, { silent: true });
    return recovered;
  }
}

/**
 * Persists the store to LocalStorage and notifies listeners on the current page.
 */
export function saveStore(nextStore, options = {}) {
  const { silent = false, reason = 'update' } = options;
  const toSave = {
    ...nextStore,
    version: SCHEMA_VERSION,
    initialized: true,
    updatedAt: new Date().toISOString(),
  };
  cachedStore = toSave;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // Graceful fallback when storage quota is exceeded or blocked
  }

  if (!silent) {
    window.dispatchEvent(new CustomEvent('mono:data-changed', { detail: { reason } }));
  }

  return toSave;
}

/**
 * Mutator helper that loads, transforms, and persists store updates.
 * Notifies the registered Cloud Firestore sync handler when active.
 */
export function updateStore(mutatorFn, reason = 'update') {
  const current = loadStore();
  const prevSnapshot = structuredClone(current);
  const draft = structuredClone(current);
  const result = mutatorFn(draft);
  saveStore(draft, { reason });

  if (remoteSyncHandler) {
    try {
      remoteSyncHandler({ prev: prevSnapshot, next: draft, reason });
    } catch {
      // Sync handler reports its own UI status
    }
  }

  return result;
}

/**
 * Resets LocalStorage back to clean starter demo data.
 */
export function resetStoreToDemo() {
  const fresh = createDefaultStore();
  saveStore(fresh, { reason: 'reset' });
  return fresh;
}

/**
 * Sync cache when another browser tab updates LocalStorage.
 */
window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) {
    cachedStore = null;
    loadStore();
    window.dispatchEvent(new CustomEvent('mono:data-changed', { detail: { reason: 'storage-sync' } }));
  }
});


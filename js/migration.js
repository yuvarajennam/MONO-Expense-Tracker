/**
 * MONO — Safe LocalStorage → Cloud Firestore Migration (Stage 04)
 * - Detects existing Stage 02/03 data in LocalStorage
 * - Never silently overwrites existing cloud data
 * - Preserves original IDs to prevent duplicate documents
 * - Verifies uploaded counts before marking migration complete
 * - Does NOT delete LocalStorage data during migration
 */

import { STORAGE_KEY } from './storage.js';
import {
  saveCategoryRemote,
  saveTransactionRemote,
  saveGoalRemote,
  saveCommitmentRemote,
  savePreferencesRemote,
  markMigrationCompleted,
  loadUserSnapshot,
} from './firestore-service.js';

const MIGRATION_FLAG_PREFIX = 'mono_migrated_uid_';

export function detectLocalMigrationData() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.initialized) return null;

    const txCount = Array.isArray(parsed.transactions) ? parsed.transactions.length : 0;
    const catCount = Array.isArray(parsed.categories) ? parsed.categories.length : 0;
    const goalCount = Array.isArray(parsed.goals) ? parsed.goals.length : 0;
    const comCount = Array.isArray(parsed.commitments) ? parsed.commitments.length : 0;
    const hasMeaningfulData = txCount > 0 || goalCount > 0 || comCount > 0 || (parsed.openingBalancePaise || 0) > 0;

    if (!hasMeaningfulData) return null;

    return {
      data: parsed,
      counts: {
        transactions: txCount,
        categories: catCount,
        goals: goalCount,
        commitments: comCount,
      },
    };
  } catch {
    return null;
  }
}

export function isMarkedMigratedLocally(uid) {
  try {
    return window.localStorage.getItem(`${MIGRATION_FLAG_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function markMigratedLocally(uid) {
  try {
    window.localStorage.setItem(`${MIGRATION_FLAG_PREFIX}${uid}`, '1');
  } catch {
    // ignore storage errors
  }
}

/**
 * Safely uploads LocalStorage data to Firestore using preserved IDs.
 * Leaves LocalStorage intact as a backup until user clears it.
 */
export async function migrateLocalDataToFirestore(uid, localData, onProgress = () => {}) {
  const categories = Array.isArray(localData.categories) ? localData.categories : [];
  const transactions = Array.isArray(localData.transactions) ? localData.transactions : [];
  const goals = Array.isArray(localData.goals) ? localData.goals : [];
  const commitments = Array.isArray(localData.commitments) ? localData.commitments : [];

  const totalSteps = categories.length + transactions.length + goals.length + commitments.length + 1;
  let done = 0;

  const report = (label) => {
    done += 1;
    onProgress({
      done,
      total: Math.max(1, totalSteps),
      pct: Math.min(100, Math.round((done / Math.max(1, totalSteps)) * 100)),
      label,
    });
  };

  // 1. Categories
  for (const cat of categories) {
    await saveCategoryRemote(uid, cat);
    report(`Migrating category: ${cat.name}`);
  }

  // 2. Transactions (preserving original IDs prevents duplicates on retry)
  for (const tx of transactions) {
    await saveTransactionRemote(uid, tx);
    report(`Migrating transaction: ${tx.title}`);
  }

  // 3. Goals
  for (const g of goals) {
    await saveGoalRemote(uid, g);
    report(`Migrating goal: ${g.title}`);
  }

  // 4. Commitments
  for (const c of commitments) {
    await saveCommitmentRemote(uid, c);
    report(`Migrating commitment: ${c.title}`);
  }

  // 5. Preferences & Opening Balance
  const prefs = localData.preferences || {};
  await savePreferencesRemote(uid, {
    currency: prefs.currency || 'INR',
    theme: prefs.theme || 'charcoal',
    weeklyDigest: typeof prefs.weeklyDigest === 'boolean' ? prefs.weeklyDigest : true,
    budgetAlerts: typeof prefs.budgetAlerts === 'boolean' ? prefs.budgetAlerts : true,
    biometricLock: typeof prefs.biometricLock === 'boolean' ? prefs.biometricLock : false,
    openingBalancePaise: Number.isSafeInteger(localData.openingBalancePaise) ? localData.openingBalancePaise : 0,
    plannedSavingsPaise: Number.isSafeInteger(localData.plannedSavingsPaise) ? localData.plannedSavingsPaise : 0,
    monthlyBudgetPaise: Number.isSafeInteger(localData.monthlyBudgetPaise) ? localData.monthlyBudgetPaise : 0,
  });
  report('Saving preferences & opening balance');

  // 6. Verification read-back
  const verified = await loadUserSnapshot(uid);
  const ok =
    verified.transactions.length >= transactions.length &&
    verified.categories.length >= categories.length &&
    verified.goals.length >= goals.length;

  if (!ok) {
    throw new Error('Migration verification failed. Local data has been kept safely intact. Please retry.');
  }

  await markMigrationCompleted(uid, 1);
  markMigratedLocally(uid);

  return { verified };
}


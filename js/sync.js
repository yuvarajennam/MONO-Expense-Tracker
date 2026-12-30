/**
 * MONO — Auth Route Protection & Firestore Synchronization Controller (Stage 04)
 * - Displays subtle auth-checking overlay while verifying Firebase session
 * - Redirects unauthenticated users to auth.html
 * - Loads user-scoped Firestore data (clean empty account for new users)
 * - Offers safe LocalStorage → Firestore migration prompt when local data exists
 * - Synchronizes every add/edit/delete/preference change to Firestore
 */

import { watchAuthState, handleGoogleRedirectResult } from './auth-service.js';
import {
  upsertUserProfile,
  loadUserSnapshot,
  saveTransactionRemote,
  deleteTransactionRemote,
  saveCategoryRemote,
  deleteCategoryRemote,
  saveGoalRemote,
  deleteGoalRemote,
  saveCommitmentRemote,
  deleteCommitmentRemote,
  savePreferencesRemote,
} from './firestore-service.js';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PREFERENCES,
  hydrateFromRemote,
  setRemoteSyncHandler,
} from './storage.js';
import {
  detectLocalMigrationData,
  isMarkedMigratedLocally,
  markMigratedLocally,
  migrateLocalDataToFirestore,
} from './migration.js';
import { iconSvg } from './icons.js';

let currentUser = null;
let initialized = false;
let pendingRetryMutation = null;

function getSyncBadgeEls() {
  return document.querySelectorAll('.sample-badge');
}

function setSyncStatus(state, label) {
  getSyncBadgeEls().forEach((badge) => {
    const dot = badge.querySelector('.sample-badge__dot');
    const text = badge.querySelector('span:last-child');
    if (text && label) text.textContent = label;
    if (dot) {
      if (state === 'synced') {
        dot.style.background = 'var(--accent-income)';
        dot.style.boxShadow = '0 0 8px rgba(102, 217, 160, 0.65)';
      } else if (state === 'syncing') {
        dot.style.background = 'var(--accent-info)';
        dot.style.boxShadow = '0 0 8px rgba(147, 184, 240, 0.65)';
      } else {
        dot.style.background = 'var(--accent-amber)';
        dot.style.boxShadow = '0 0 8px rgba(230, 198, 135, 0.65)';
      }
    }
  });
}

function ensureAuthOverlay() {
  let overlay = document.getElementById('mono-auth-overlay');
  if (overlay) return overlay;

  overlay = document.createElement('div');
  overlay.id = 'mono-auth-overlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 300;
    background: var(--bg-canvas, #0b0b0d);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
    transition: opacity 260ms ease;
  `;
  overlay.innerHTML = `
    <div style="width:44px; height:44px; border-radius:14px; background:linear-gradient(145deg,#f5f3ee,#c8c3b8); color:#0d0d0f; display:grid; place-items:center; font-weight:700; font-size:1.1rem;">M</div>
    <div style="font-size:0.85rem; color:#9a99a0; letter-spacing:0.04em;">Checking your MONO session…</div>
  `;
  document.body.appendChild(overlay);
  return overlay;
}

function hideAuthOverlay() {
  const overlay = document.getElementById('mono-auth-overlay');
  if (!overlay) return;
  overlay.style.opacity = '0';
  overlay.style.pointerEvents = 'none';
  window.setTimeout(() => overlay.remove(), 280);
}

/**
 * Diffs a collection between prev & next snapshots and syncs added/updated/deleted docs.
 */
async function syncCollectionDiff(prevArr, nextArr, saveFn, deleteFn) {
  const prevMap = new Map(prevArr.map((i) => [i.id, JSON.stringify(i)]));
  const nextMap = new Map(nextArr.map((i) => [i.id, i]));

  const ops = [];
  for (const item of nextArr) {
    if (prevMap.get(item.id) !== JSON.stringify(item)) {
      ops.push(saveFn(item));
    }
  }
  for (const prevItem of prevArr) {
    if (!nextMap.has(prevItem.id)) {
      ops.push(deleteFn(prevItem.id));
    }
  }
  await Promise.all(ops);
}

async function handleStoreMutation({ prev, next, reason }) {
  if (!currentUser) return;
  const uid = currentUser.uid;
  setSyncStatus('syncing', 'Syncing…');

  try {
    if (reason.startsWith('transaction')) {
      await syncCollectionDiff(
        prev.transactions,
        next.transactions,
        (tx) => saveTransactionRemote(uid, tx),
        (id) => deleteTransactionRemote(uid, id)
      );
    } else if (reason.startsWith('category')) {
      await syncCollectionDiff(
        prev.categories,
        next.categories,
        (c) => saveCategoryRemote(uid, c),
        (id) => deleteCategoryRemote(uid, id)
      );
      // Category deletion may also reassign transactions
      await syncCollectionDiff(
        prev.transactions,
        next.transactions,
        (tx) => saveTransactionRemote(uid, tx),
        (id) => deleteTransactionRemote(uid, id)
      );
    } else if (reason.startsWith('goal')) {
      await syncCollectionDiff(
        prev.goals,
        next.goals,
        (g) => saveGoalRemote(uid, g),
        (id) => deleteGoalRemote(uid, id)
      );
    } else if (reason.startsWith('commitment')) {
      await syncCollectionDiff(
        prev.commitments,
        next.commitments,
        (c) => saveCommitmentRemote(uid, c),
        (id) => deleteCommitmentRemote(uid, id)
      );
    } else if (
      reason === 'preferences' ||
      reason === 'opening-balance' ||
      reason === 'planned-savings' ||
      reason === 'monthly-budget'
    ) {
      await savePreferencesRemote(uid, {
        ...next.preferences,
        openingBalancePaise: next.openingBalancePaise,
        plannedSavingsPaise: next.plannedSavingsPaise,
        monthlyBudgetPaise: next.monthlyBudgetPaise,
      });
    } else if (reason === 'reset') {
      await syncCollectionDiff(prev.categories, next.categories, (c) => saveCategoryRemote(uid, c), (id) => deleteCategoryRemote(uid, id));
      await syncCollectionDiff(prev.transactions, next.transactions, (t) => saveTransactionRemote(uid, t), (id) => deleteTransactionRemote(uid, id));
      await syncCollectionDiff(prev.goals, next.goals, (g) => saveGoalRemote(uid, g), (id) => deleteGoalRemote(uid, id));
      await syncCollectionDiff(prev.commitments, next.commitments, (c) => saveCommitmentRemote(uid, c), (id) => deleteCommitmentRemote(uid, id));
      await savePreferencesRemote(uid, {
        ...next.preferences,
        openingBalancePaise: next.openingBalancePaise,
        plannedSavingsPaise: next.plannedSavingsPaise,
        monthlyBudgetPaise: next.monthlyBudgetPaise,
      });
    }
    setSyncStatus('synced', 'Cloud Synced');
    pendingRetryMutation = null;
  } catch (err) {
    console.error('[MONO Sync Error]', err);
    pendingRetryMutation = { prev, next, reason };
    setSyncStatus('error', navigator.onLine ? 'Sync error' : 'Offline');
  }
}

function showMigrationSheet(user, localInfo, hasExistingCloudData) {
  if (document.getElementById('mono-migrate-sheet')) return;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop is-open';
  const sheet = document.createElement('aside');
  sheet.id = 'mono-migrate-sheet';
  sheet.className = 'bottom-sheet is-open';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');

  const c = localInfo.counts;
  sheet.innerHTML = `
    <div class="sheet-handle" aria-hidden="true"></div>
    <div class="sheet-header">
      <div>
        <h2 class="sheet-title">Migrate Local Data?</h2>
        <p class="sheet-subtitle">Existing Stage 02/03 data found on this browser</p>
      </div>
    </div>
    <div class="detail-note" style="margin-top:0; margin-bottom:14px;">
      Found <strong>${c.transactions}</strong> transactions, <strong>${c.categories}</strong> categories,
      <strong>${c.goals}</strong> goals, and <strong>${c.commitments}</strong> commitments.
      ${hasExistingCloudData
        ? '<br/><span style="color:var(--accent-amber);">Your cloud account already has data. Migrating merges by ID without clearing LocalStorage.</span>'
        : '<br/>LocalStorage remains untouched as a backup until verified.'}
    </div>
    <div id="migrate-progress-wrap" hidden style="margin-bottom:14px;">
      <div class="progress"><div class="progress__fill progress__fill--income" id="migrate-bar" style="width:0%"></div></div>
      <p id="migrate-label" class="text-muted" style="font-size:var(--text-xs); margin-top:6px;">Preparing…</p>
    </div>
    <p id="migrate-error" class="field__error" style="margin-bottom:10px;"></p>
    <div class="sheet-actions" id="migrate-actions">
      <button type="button" class="btn btn--ghost" id="btn-skip-migrate">Start Fresh</button>
      <button type="button" class="btn btn--primary" id="btn-run-migrate">
        ${iconSvg('check', 'icon icon--xs')}
        <span>Migrate to Cloud</span>
      </button>
    </div>
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);

  const close = () => {
    backdrop.remove();
    sheet.remove();
  };

  sheet.querySelector('#btn-skip-migrate').addEventListener('click', () => {
    markMigratedLocally(user.uid);
    close();
  });

  sheet.querySelector('#btn-run-migrate').addEventListener('click', async () => {
    const progWrap = sheet.querySelector('#migrate-progress-wrap');
    const bar = sheet.querySelector('#migrate-bar');
    const label = sheet.querySelector('#migrate-label');
    const errEl = sheet.querySelector('#migrate-error');
    const actions = sheet.querySelector('#migrate-actions');

    progWrap.hidden = false;
    errEl.style.display = 'none';
    actions.style.opacity = '0.5';
    actions.style.pointerEvents = 'none';

    try {
      const { verified } = await migrateLocalDataToFirestore(user.uid, localInfo.data, (p) => {
        bar.style.width = `${p.pct}%`;
        label.textContent = p.label;
      });
      hydrateFromCloudSnapshot(verified);
      setSyncStatus('synced', 'Cloud Synced');
      label.textContent = 'Migration verified! Local backup retained safely.';
      window.setTimeout(close, 900);
    } catch (err) {
      errEl.textContent = err.message || 'Migration interrupted. Please retry.';
      errEl.style.display = 'block';
      actions.style.opacity = '1';
      actions.style.pointerEvents = 'auto';
    }
  });
}

function hydrateFromCloudSnapshot(snapshot) {
  const prefDoc = snapshot.preferencesDoc || {};
  hydrateFromRemote({
    openingBalancePaise: Number.isSafeInteger(prefDoc.openingBalancePaise) ? prefDoc.openingBalancePaise : 0,
    plannedSavingsPaise: Number.isSafeInteger(prefDoc.plannedSavingsPaise) ? prefDoc.plannedSavingsPaise : 0,
    monthlyBudgetPaise: Number.isSafeInteger(prefDoc.monthlyBudgetPaise) ? prefDoc.monthlyBudgetPaise : 0,
    transactions: snapshot.transactions,
    categories: snapshot.categories.length > 0 ? snapshot.categories : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    goals: snapshot.goals,
    commitments: snapshot.commitments,
    preferences: {
      theme: prefDoc.theme || DEFAULT_PREFERENCES.theme,
      currency: prefDoc.currency || DEFAULT_PREFERENCES.currency,
      weeklyDigest: typeof prefDoc.weeklyDigest === 'boolean' ? prefDoc.weeklyDigest : true,
      budgetAlerts: typeof prefDoc.budgetAlerts === 'boolean' ? prefDoc.budgetAlerts : true,
      biometricLock: typeof prefDoc.biometricLock === 'boolean' ? prefDoc.biometricLock : false,
    },
  });
}

export function getActiveAuthUser() {
  return currentUser;
}

/**
 * Starts route protection & live cloud hydration on authenticated pages.
 */
export function initCloudSync() {
  if (initialized) return;
  initialized = true;
  ensureAuthOverlay();

  // Wait for any pending OAuth redirect result BEFORE allowing route guard redirect
  handleGoogleRedirectResult()
    .catch((err) => {
      console.error('[MONO Redirect Result Error]', err);
    })
    .finally(() => {
      watchAuthState(async (user) => {
        console.info('[MONO Auth] app onAuthStateChanged:', user ? `uid=${user.uid}` : 'null');
        if (!user) {
          console.info('[MONO Auth] Route guard redirecting unauthenticated user → auth.html');
          currentUser = null;
          setRemoteSyncHandler(null);
          window.location.replace('auth.html');
          return;
        }

        currentUser = user;
        setSyncStatus('syncing', 'Loading…');

        try {
          const profileInfo = await upsertUserProfile(user);
          const snapshot = await loadUserSnapshot(user.uid);

          // For a brand-new account with zero categories, seed starter categories only (NO fabricated transactions!)
          if (snapshot.categories.length === 0) {
            await Promise.all(DEFAULT_CATEGORIES.map((c) => saveCategoryRemote(user.uid, c)));
            snapshot.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
          }

          hydrateFromCloudSnapshot(snapshot);
          setRemoteSyncHandler(handleStoreMutation);
          setSyncStatus('synced', 'Cloud Synced');

          window.dispatchEvent(new CustomEvent('mono:auth-ready', { detail: { user } }));

          // Offer safe one-time migration prompt if local data exists
          const localInfo = detectLocalMigrationData();
          const cloudMigrated = (profileInfo.data?.migrationVersion || 0) >= 1;
          if (localInfo && !cloudMigrated && !isMarkedMigratedLocally(user.uid)) {
            showMigrationSheet(user, localInfo, snapshot.hasExistingCloudData);
          }
        } catch (err) {
          console.error('[MONO Cloud Init Error]', err);
          setSyncStatus('error', navigator.onLine ? 'Cloud error' : 'Offline');
        } finally {
          hideAuthOverlay();
        }
      });
    });
}

window.addEventListener('online', () => {
  if (!currentUser) return;
  if (pendingRetryMutation) {
    const retry = pendingRetryMutation;
    pendingRetryMutation = null;
    handleStoreMutation(retry);
  } else {
    setSyncStatus('synced', 'Cloud Synced');
  }
});
window.addEventListener('offline', () => {
  setSyncStatus('error', 'Offline');
});


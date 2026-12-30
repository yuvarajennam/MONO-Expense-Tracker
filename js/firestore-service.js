/**
 * MONO — Cloud Firestore Database Service (Stage 04)
 * User-scoped data model:
 *   users/{uid}
 *   users/{uid}/transactions/{transactionId}
 *   users/{uid}/categories/{categoryId}
 *   users/{uid}/goals/{goalId}
 *   users/{uid}/commitments/{commitmentId}
 *   users/{uid}/assets/{assetId}
 *   users/{uid}/liabilities/{liabilityId}
 *   users/{uid}/preferences/settings
 */

import {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { db } from './firebase-config.js';

function userDocRef(uid) {
  return doc(db, 'users', uid);
}

function subColRef(uid, subName) {
  return collection(db, 'users', uid, subName);
}

function subDocRef(uid, subName, docId) {
  return doc(db, 'users', uid, subName, docId);
}

/**
 * Creates or updates the authenticated user's profile document.
 */
export async function upsertUserProfile(user, extra = {}) {
  const ref = userDocRef(user.uid);
  const existing = await getDoc(ref);

  const payload = {
    uid: user.uid,
    name: extra.name || user.displayName || (user.email ? user.email.split('@')[0] : 'MONO User'),
    email: user.email || '',
    phone: user.phoneNumber || '',
    photoURL: user.photoURL || '',
    updatedAt: serverTimestamp(),
  };

  if (!existing.exists()) {
    payload.createdAt = serverTimestamp();
    payload.migrationVersion = 0;
  }

  await setDoc(ref, payload, { merge: true });
  return { ...payload, existsBefore: existing.exists(), data: existing.exists() ? existing.data() : {} };
}

export async function getUserProfile(uid) {
  const snap = await getDoc(userDocRef(uid));
  return snap.exists() ? snap.data() : null;
}

export async function markMigrationCompleted(uid, version = 1) {
  await setDoc(
    userDocRef(uid),
    { migrationVersion: version, migratedAt: serverTimestamp(), updatedAt: serverTimestamp() },
    { merge: true }
  );
}

/**
 * Loads all user-scoped collections in parallel.
 */
export async function loadUserSnapshot(uid) {
  const [txSnap, catSnap, goalSnap, comSnap, prefSnap, profileSnap] = await Promise.all([
    getDocs(subColRef(uid, 'transactions')),
    getDocs(subColRef(uid, 'categories')),
    getDocs(subColRef(uid, 'goals')),
    getDocs(subColRef(uid, 'commitments')),
    getDoc(subDocRef(uid, 'preferences', 'settings')),
    getDoc(userDocRef(uid)),
  ]);

  const toArray = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    profile: profileSnap.exists() ? profileSnap.data() : null,
    preferencesDoc: prefSnap.exists() ? prefSnap.data() : null,
    transactions: toArray(txSnap),
    categories: toArray(catSnap),
    goals: toArray(goalSnap),
    commitments: toArray(comSnap),
    hasExistingCloudData:
      txSnap.size > 0 || goalSnap.size > 0 || comSnap.size > 0 || prefSnap.exists(),
  };
}

/* --- Individual CRUD helpers --- */

export async function saveTransactionRemote(uid, tx) {
  await setDoc(subDocRef(uid, 'transactions', tx.id), {
    id: tx.id,
    title: tx.title,
    amountPaise: tx.amountPaise,
    type: tx.type,
    categoryId: tx.categoryId,
    date: tx.date,
    time: tx.time || '12:00',
    note: tx.note || '',
    createdAt: tx.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteTransactionRemote(uid, txId) {
  await deleteDoc(subDocRef(uid, 'transactions', txId));
}

export async function saveCategoryRemote(uid, cat) {
  await setDoc(subDocRef(uid, 'categories', cat.id), {
    id: cat.id,
    name: cat.name,
    type: cat.type,
    icon: cat.icon,
    color: cat.color,
    isDefault: Boolean(cat.isDefault),
    createdAt: cat.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteCategoryRemote(uid, catId) {
  await deleteDoc(subDocRef(uid, 'categories', catId));
}

export async function saveGoalRemote(uid, goal) {
  await setDoc(subDocRef(uid, 'goals', goal.id), {
    id: goal.id,
    title: goal.title,
    savedPaise: goal.savedPaise,
    targetPaise: goal.targetPaise,
    targetDate: goal.targetDate || '',
    icon: goal.icon || 'target',
    colorClass: goal.colorClass || 'progress__fill--income',
    contributions: Array.isArray(goal.contributions) ? goal.contributions : [],
    createdAt: goal.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteGoalRemote(uid, goalId) {
  await deleteDoc(subDocRef(uid, 'goals', goalId));
}

export async function saveCommitmentRemote(uid, com) {
  await setDoc(subDocRef(uid, 'commitments', com.id), {
    id: com.id,
    title: com.title,
    amountPaise: com.amountPaise,
    dueDate: com.dueDate || '',
    note: com.note || '',
    status: com.status || 'upcoming',
    createdAt: com.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteCommitmentRemote(uid, comId) {
  await deleteDoc(subDocRef(uid, 'commitments', comId));
}

export async function savePreferencesRemote(uid, prefsPayload) {
  await setDoc(
    subDocRef(uid, 'preferences', 'settings'),
    {
      ...prefsPayload,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}


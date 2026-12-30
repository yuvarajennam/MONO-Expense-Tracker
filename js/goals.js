/**
 * MONO — Financial Goals Manager (Stage 03 · Feature 05)
 * Supports creating, editing, deleting goals and recording contributions
 * in integer paise with exact completion percentage and remaining amount.
 */

import { loadStore, updateStore } from './storage.js';
import { parseAmountToPaise } from './money.js';

export function getGoals() {
  return loadStore().goals;
}

export function getGoalById(id) {
  return loadStore().goals.find((g) => g.id === id) || null;
}

export function computeGoalProgress(goal) {
  const savedPaise = Number.isSafeInteger(goal?.savedPaise) ? goal.savedPaise : 0;
  const targetPaise = Number.isSafeInteger(goal?.targetPaise) && goal.targetPaise > 0 ? goal.targetPaise : 1;
  const rawPct = (savedPaise / targetPaise) * 100;
  const pct = Math.min(100, Math.round(rawPct * 10) / 10);
  const remainingPaise = Math.max(0, targetPaise - savedPaise);
  const isComplete = savedPaise >= targetPaise;
  const contributionCount = Array.isArray(goal?.contributions) ? goal.contributions.length : 0;

  return {
    savedPaise,
    targetPaise,
    pct,
    displayPct: Math.round(pct),
    remainingPaise,
    isComplete,
    contributionCount,
  };
}

export function createGoal(input) {
  const title = String(input.title || '').trim().replace(/\s+/g, ' ');
  if (title.length < 2) {
    return { ok: false, error: 'Enter a goal name (at least 2 characters).' };
  }
  if (title.length > 48) {
    return { ok: false, error: 'Goal name must be 48 characters or fewer.' };
  }

  const savedCheck = parseAmountToPaise(input.savedAmount ?? '0', { allowZero: true });
  if (!savedCheck.valid) return { ok: false, error: `Starting amount: ${savedCheck.error}` };

  const targetCheck = parseAmountToPaise(input.targetAmount, { allowZero: false });
  if (!targetCheck.valid) return { ok: false, error: `Target amount: ${targetCheck.error}` };

  const targetDate = String(input.targetDate || '').trim();
  const contributions = [];
  if (savedCheck.paise > 0) {
    contributions.push({
      id: `gc-${Date.now().toString(36)}`,
      amountPaise: savedCheck.paise,
      date: new Date().toISOString().slice(0, 10),
      note: 'Initial balance',
      createdAt: new Date().toISOString(),
    });
  }

  const goal = {
    id: `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    savedPaise: savedCheck.paise,
    targetPaise: targetCheck.paise,
    targetDate,
    icon: input.icon || 'target',
    colorClass: input.colorClass || 'progress__fill--income',
    contributions,
  };

  updateStore((store) => {
    store.goals.push(goal);
  }, 'goal-add');

  return { ok: true, goal };
}

export function updateGoal(goalId, input) {
  const existing = getGoalById(goalId);
  if (!existing) return { ok: false, error: 'Goal not found.' };

  const title = String(input.title ?? existing.title).trim().replace(/\s+/g, ' ');
  if (title.length < 2) {
    return { ok: false, error: 'Enter a goal name (at least 2 characters).' };
  }

  const targetCheck = parseAmountToPaise(input.targetAmount, { allowZero: false });
  if (!targetCheck.valid) return { ok: false, error: `Target amount: ${targetCheck.error}` };

  let updated = null;
  updateStore((store) => {
    const idx = store.goals.findIndex((g) => g.id === goalId);
    if (idx >= 0) {
      updated = {
        ...store.goals[idx],
        title,
        targetPaise: targetCheck.paise,
        targetDate: String(input.targetDate ?? store.goals[idx].targetDate).trim(),
      };
      store.goals[idx] = updated;
    }
  }, 'goal-edit');

  return { ok: true, goal: updated };
}

export function addGoalContribution(goalId, input) {
  const existing = getGoalById(goalId);
  if (!existing) return { ok: false, error: 'Goal not found.' };

  const amountCheck = parseAmountToPaise(input.amount, { allowZero: false });
  if (!amountCheck.valid) return { ok: false, error: amountCheck.error };

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || ''))
    ? String(input.date)
    : new Date().toISOString().slice(0, 10);
  const note = String(input.note || '').trim().slice(0, 100);

  const contribution = {
    id: `gc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    amountPaise: amountCheck.paise,
    date,
    note: note || 'Goal contribution',
    createdAt: new Date().toISOString(),
  };

  let updatedGoal = null;
  updateStore((store) => {
    const idx = store.goals.findIndex((g) => g.id === goalId);
    if (idx >= 0) {
      const g = store.goals[idx];
      if (!Array.isArray(g.contributions)) g.contributions = [];
      g.contributions.unshift(contribution);
      g.savedPaise += amountCheck.paise;
      updatedGoal = g;
    }
  }, 'goal-contribution');

  return { ok: true, goal: updatedGoal, contribution };
}

export function deleteGoal(goalId) {
  const existing = getGoalById(goalId);
  if (!existing) return { ok: false, error: 'Goal not found.' };

  updateStore((store) => {
    store.goals = store.goals.filter((g) => g.id !== goalId);
  }, 'goal-delete');

  return { ok: true, deleted: existing };
}


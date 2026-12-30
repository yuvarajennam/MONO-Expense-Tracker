/**
 * MONO — Category Management Module (Stage 02)
 * Handles custom income & expense categories with strict validation:
 * - Max 2 words per category name
 * - 2 to 24 character limit
 * - Icon and color selection
 * - Prevents deleting categories that still have transactions unless reassigned
 */

import { loadStore, updateStore } from './storage.js';

export const CATEGORY_ICON_OPTIONS = [
  'utensils',
  'home',
  'car',
  'shopping-bag',
  'zap',
  'briefcase',
  'sparkles',
  'trending-up',
  'coffee',
  'heart',
  'film',
  'plane',
  'laptop-minimal',
  'wallet',
  'credit-card',
  'landmark',
  'target',
];

export const CATEGORY_COLOR_OPTIONS = [
  '#66d9a0', // Sage income green
  '#93b8f0', // Soft sky blue
  '#e6c687', // Warm champagne amber
  '#b7a8f2', // Soft lavender
  '#f28d82', // Muted coral rose
  '#dfd7c8', // Warm titanium
];

export function getCategories() {
  return loadStore().categories;
}

export function getCategoriesByType(type) {
  return loadStore().categories.filter((c) => c.type === type);
}

export function getCategoryById(id) {
  return loadStore().categories.find((c) => c.id === id) || null;
}

export function countTransactionsForCategory(categoryId) {
  return loadStore().transactions.filter((tx) => tx.categoryId === categoryId).length;
}

/**
 * Validates category name (max 2 words, 2-24 chars) and uniqueness within type.
 */
export function validateCategoryInput({ name, type, icon, color }, excludeId = null) {
  const trimmed = String(name || '').trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { valid: false, error: 'Category name must be at least 2 characters.' };
  }
  if (trimmed.length > 24) {
    return { valid: false, error: 'Category name must be 24 characters or fewer.' };
  }

  const words = trimmed.split(' ').filter(Boolean);
  if (words.length > 2) {
    return { valid: false, error: 'Category name can contain at most two words.' };
  }

  if (type !== 'income' && type !== 'expense') {
    return { valid: false, error: 'Choose either income or expense.' };
  }

  const duplicate = loadStore().categories.some(
    (cat) =>
      cat.id !== excludeId &&
      cat.type === type &&
      cat.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (duplicate) {
    return { valid: false, error: `A ${type} category named "${trimmed}" already exists.` };
  }

  const safeIcon = CATEGORY_ICON_OPTIONS.includes(icon) ? icon : 'tag';
  const safeColor = CATEGORY_COLOR_OPTIONS.includes(color) ? color : CATEGORY_COLOR_OPTIONS[0];

  return {
    valid: true,
    value: {
      name: trimmed,
      type,
      icon: safeIcon === 'tag' ? 'wallet' : safeIcon,
      color: safeColor,
    },
  };
}

export function createCategory(input) {
  const check = validateCategoryInput(input);
  if (!check.valid) return { ok: false, error: check.error };

  const newCat = {
    id: `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ...check.value,
    isDefault: false,
  };

  updateStore((store) => {
    store.categories.push(newCat);
  }, 'category-add');

  return { ok: true, category: newCat };
}

export function updateCategory(categoryId, input) {
  const existing = getCategoryById(categoryId);
  if (!existing) return { ok: false, error: 'Category not found.' };

  const check = validateCategoryInput(
    {
      name: input.name ?? existing.name,
      type: existing.type, // Preserve type so existing transactions never mismatch
      icon: input.icon ?? existing.icon,
      color: input.color ?? existing.color,
    },
    categoryId
  );
  if (!check.valid) return { ok: false, error: check.error };

  let updated = null;
  updateStore((store) => {
    const idx = store.categories.findIndex((c) => c.id === categoryId);
    if (idx >= 0) {
      updated = { ...store.categories[idx], ...check.value };
      store.categories[idx] = updated;
    }
  }, 'category-edit');

  return { ok: true, category: updated };
}

/**
 * Deletes a category.
 * If transactions reference it, requires a valid `reassignToCategoryId` of the same type.
 */
export function deleteCategory(categoryId, reassignToCategoryId = null) {
  const store = loadStore();
  const target = store.categories.find((c) => c.id === categoryId);
  if (!target) return { ok: false, error: 'Category not found.' };

  const sameTypeOthers = store.categories.filter((c) => c.type === target.type && c.id !== categoryId);
  const usedCount = store.transactions.filter((tx) => tx.categoryId === categoryId).length;

  if (sameTypeOthers.length === 0) {
    return {
      ok: false,
      error: `Keep at least one ${target.type} category.`,
    };
  }

  if (usedCount > 0) {
    if (!reassignToCategoryId) {
      return {
        ok: false,
        requiresReassign: true,
        count: usedCount,
        alternatives: sameTypeOthers,
        error: `${usedCount} transaction${usedCount === 1 ? '' : 's'} still use "${target.name}". Reassign them first.`,
      };
    }

    const fallback = sameTypeOthers.find((c) => c.id === reassignToCategoryId);
    if (!fallback) {
      return { ok: false, error: 'Select a valid replacement category of the same type.' };
    }
  }

  updateStore((draft) => {
    if (usedCount > 0 && reassignToCategoryId) {
      draft.transactions.forEach((tx) => {
        if (tx.categoryId === categoryId) {
          tx.categoryId = reassignToCategoryId;
          tx.updatedAt = new Date().toISOString();
        }
      });
    }
    draft.categories = draft.categories.filter((c) => c.id !== categoryId);
  }, 'category-delete');

  return { ok: true, reassigned: usedCount };
}


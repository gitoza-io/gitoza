import { useCallback, useEffect, useState } from "react";
import { personalSavedSearchSignature } from "../utils/personalSavedSearchLabel";

const MAX_SAVES = 30;

export function personalSavedSearchStorageKey(repoSlug, entity) {
  return `savedSearches.${entity}.${repoSlug || "default"}`;
}

function normalizeChips(chips) {
  return Array.isArray(chips)
    ? chips.filter((c) => c?.key && String(c.value ?? "").trim())
    : [];
}

export function readPersonalSavedSearches(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && Array.isArray(item.chips))
      .map((item) => ({
        id: String(item.id || personalSavedSearchSignature(item.chips) || item.name || ""),
        chips: normalizeChips(item.chips),
      }))
      .filter((item) => item.id && item.chips.length);
  } catch {
    return [];
  }
}

function writeSaves(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore quota / private mode
  }
}

export function upsertPersonalSavedSearch(prev, chips) {
  const nextChips = normalizeChips(chips);
  if (!nextChips.length) return Array.isArray(prev) ? prev : [];
  const signature = personalSavedSearchSignature(nextChips);
  const without = (Array.isArray(prev) ? prev : []).filter(
    (item) => personalSavedSearchSignature(item.chips) !== signature,
  );
  return [{ id: `${Date.now()}`, chips: nextChips }, ...without].slice(0, MAX_SAVES);
}

/**
 * Unnamed personal search saves for Tickets or Test Repository.
 * @param {string | null | undefined} repoSlug
 * @param {"tickets" | "cases"} entity
 */
export function usePersonalSavedSearches(repoSlug, entity) {
  const key = personalSavedSearchStorageKey(repoSlug, entity);
  const [saves, setSaves] = useState(() => readPersonalSavedSearches(key));

  useEffect(() => {
    setSaves(readPersonalSavedSearches(key));
  }, [key]);

  const saveCurrent = useCallback(
    (chips) => {
      const nextChips = normalizeChips(chips);
      if (nextChips.length === 0) return false;
      setSaves((prev) => {
        const next = upsertPersonalSavedSearch(prev, nextChips);
        writeSaves(key, next);
        return next;
      });
      return true;
    },
    [key],
  );

  const removeSave = useCallback(
    (id) => {
      setSaves((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeSaves(key, next);
        return next;
      });
    },
    [key],
  );

  return { saves, saveCurrent, removeSave };
}

import { useCallback, useEffect, useState } from "react";

const MAX_SAVES = 30;

function storageKey(repoSlug, entity) {
  return `savedSearches.${entity}.${repoSlug || "default"}`;
}

function readSaves(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.name === "string" && Array.isArray(item.chips))
      .map((item) => ({
        id: String(item.id || item.name),
        name: String(item.name).trim(),
        chips: item.chips.filter((c) => c && c.key && String(c.value ?? "").trim()),
      }))
      .filter((item) => item.name && item.chips.length);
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

/**
 * Named personal search saves for Tickets or Test Repository.
 * @param {string | null | undefined} repoSlug
 * @param {"tickets" | "cases"} entity
 */
export function usePersonalSavedSearches(repoSlug, entity) {
  const key = storageKey(repoSlug, entity);
  const [saves, setSaves] = useState(() => readSaves(key));

  useEffect(() => {
    setSaves(readSaves(key));
  }, [key]);

  const saveCurrent = useCallback(
    (name, chips) => {
      const trimmed = String(name ?? "").trim();
      const nextChips = Array.isArray(chips) ? chips.filter((c) => c?.key && String(c.value ?? "").trim()) : [];
      if (!trimmed || nextChips.length === 0) return false;
      setSaves((prev) => {
        const without = prev.filter((item) => item.name.toLowerCase() !== trimmed.toLowerCase());
        const next = [
          { id: `${Date.now()}`, name: trimmed, chips: nextChips },
          ...without,
        ].slice(0, MAX_SAVES);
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

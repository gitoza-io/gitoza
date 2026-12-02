const MAX_HISTORY = 8;

function storageKey(repoSlug) {
  return `automation.resultsRootHistory.${repoSlug}`;
}

/**
 * Load MRU absolute results-root paths for a workspace.
 * @param {string | null | undefined} repoSlug
 * @returns {string[]}
 */
export function loadResultsRootHistory(repoSlug) {
  const slug = (repoSlug ?? "").trim();
  if (!slug || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(slug));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter(Boolean)
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

/**
 * Push a successfully applied absolute path to the front of MRU history.
 * @param {string | null | undefined} repoSlug
 * @param {string} path
 * @returns {string[]}
 */
export function pushResultsRootHistory(repoSlug, path) {
  const slug = (repoSlug ?? "").trim();
  const trimmed = (path ?? "").trim();
  if (!slug || !trimmed || typeof localStorage === "undefined") {
    return loadResultsRootHistory(slug);
  }
  const prev = loadResultsRootHistory(slug).filter(
    (p) => p.replace(/[/\\]+$/, "") !== trimmed.replace(/[/\\]+$/, ""),
  );
  const next = [trimmed, ...prev].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(storageKey(slug), JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

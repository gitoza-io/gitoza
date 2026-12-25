/**
 * Resolve the file path an editor draft may persist to.
 * Returns null unless the form is ready and synced/detail/selected paths all match.
 *
 * Snapshot saves must keep using the path closed over when that draft was active,
 * not the latest tree selection.
 *
 * @param {{
 *   ready?: boolean,
 *   syncedPath?: string | null,
 *   detailPath?: string | null,
 *   selectedPath?: string | null,
 * }} args
 * @returns {string | null}
 */
export function syncedSaveTarget({
  ready = false,
  syncedPath = null,
  detailPath = null,
  selectedPath = null,
} = {}) {
  if (!ready) return null;
  const synced = String(syncedPath || "").trim();
  const detail = String(detailPath || "").trim();
  const selected = String(selectedPath || "").trim();
  if (!synced || !detail || !selected) return null;
  if (synced !== detail || synced !== selected) return null;
  return synced;
}

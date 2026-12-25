import { collectExpandKeysForFolderPath, getParentDirectoryPath, projectPathFromDirectory } from "./caseTree";
import { VIRTUAL_CASE_LIST_THRESHOLD } from "../constants/virtualCaseList";
import { WIKI_ROOT, wikiFolderFromPath } from "../constants/wikiPaths";
import { parseReleaseId } from "../constants/releasePaths";
import { projectFocusForTicketOpen } from "../constants/ticketPaths";

function cssEscape(value) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, "\\$&");
}

function normalizePath(path) {
  return String(path || "")
    .replace(/\\/g, "/")
    .replace(/\/+$/, "");
}

/** Selector for a case/ticket/wiki row. */
export function entityRowSelector(filePath) {
  const path = normalizePath(filePath);
  if (!path) return null;
  return `[data-case-file-path="${cssEscape(path)}"]`;
}

/** Selector for a folder/run tree row. */
export function folderRowSelector(directoryPath) {
  const path = normalizePath(directoryPath);
  if (!path) return null;
  return `[data-folder-path="${cssEscape(path)}"]`;
}

export function scrollSelectorIntoView(selector) {
  if (!selector || typeof document === "undefined") return false;
  const el = document.querySelector(selector);
  if (!el || typeof el.scrollIntoView !== "function") return false;
  el.scrollIntoView({ block: "nearest", behavior: "auto" });
  return true;
}

export function scrollEntityRowIntoView(filePath) {
  return scrollSelectorIntoView(entityRowSelector(filePath));
}

export function scrollFolderRowIntoView(directoryPath) {
  return scrollSelectorIntoView(folderRowSelector(directoryPath));
}

/** Run after layout so expanded rows exist in the DOM. */
export function scheduleRevealScroll(run) {
  if (typeof run !== "function") return () => {};
  if (typeof requestAnimationFrame !== "function") {
    run();
    return () => {};
  }
  let cancelled = false;
  const outer = requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!cancelled) run();
    });
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(outer);
  };
}

export function mergeExpandKeys(prev, keys) {
  const next = new Set(prev);
  let changed = false;
  for (const key of keys || []) {
    if (!key || next.has(key)) continue;
    next.add(key);
    changed = true;
  }
  return changed ? next : prev;
}

export function expandKeysForFolder(tree, directoryPath) {
  return collectExpandKeysForFolderPath(tree, directoryPath);
}

export function pathIsUnderOrEqual(path, root) {
  const p = normalizePath(path);
  const r = normalizePath(root);
  if (!r) return true;
  if (!p) return false;
  return p === r || p.startsWith(`${r}/`);
}

/**
 * Locate a case/ticket/wiki row in a CaseTree built from folders + rows.
 * `listId` matches VirtualCaseList pathKey.
 */
export function findCaseInBuiltTree(nodes, filePath, prefix = "") {
  const want = normalizePath(filePath);
  if (!want) return null;
  for (const node of nodes || []) {
    const pathKey = prefix ? `${prefix}/${node.name}` : node.name;
    const cases = node.cases ?? [];
    const index = cases.findIndex((c) => normalizePath(c?.file_path) === want);
    if (index >= 0) {
      return { listId: pathKey, index, count: cases.length };
    }
    const nested = findCaseInBuiltTree(node.children, want, pathKey);
    if (nested) return nested;
  }
  return null;
}

export function shouldVirtualizeCaseList(count) {
  return Number(count) >= VIRTUAL_CASE_LIST_THRESHOLD;
}

/**
 * Keep fetching until `filePath` is in the window, or the list is exhausted.
 * `fetchMore` must resolve to the latest items array.
 */
export async function loadUntilFilePath(filePath, { getItems, hasMore, fetchMore, maxSteps = 40 } = {}) {
  const want = normalizePath(filePath);
  if (!want || typeof getItems !== "function") return false;
  let steps = 0;
  while (steps < maxSteps) {
    const items = getItems() || [];
    if (items.some((row) => normalizePath(row?.file_path) === want)) return true;
    if (typeof hasMore === "function" ? !hasMore() : !hasMore) return false;
    if (typeof fetchMore !== "function") return false;
    const before = items.length;
    const next = await fetchMore();
    const afterItems = Array.isArray(next) ? next : getItems() || [];
    if (afterItems.length <= before && !(typeof hasMore === "function" ? hasMore() : hasMore)) {
      return afterItems.some((row) => normalizePath(row?.file_path) === want);
    }
    steps += 1;
  }
  return (getItems() || []).some((row) => normalizePath(row?.file_path) === want);
}

/**
 * Multi-select lists highlight `selectedPaths`. Deep-links set `openPath` without
 * updating that set, so the open row must still count as selected.
 */
export function rowIsSelectedInList(filePath, { openPath = null, selectedPaths = null, multiSelectActive = false } = {}) {
  const path = normalizePath(filePath);
  if (!path) return false;
  if (normalizePath(openPath) === path) return true;
  if (multiSelectActive && selectedPaths?.has(filePath)) return true;
  if (multiSelectActive && selectedPaths?.has(path)) return true;
  return false;
}

/** Keep an existing multi-select when it already includes the open row. */
export function selectedPathsForOpenEntity(selectedPaths, openPath) {
  const want = String(openPath || "").trim();
  if (!want) return selectedPaths instanceof Set ? selectedPaths : new Set();
  if (selectedPaths?.has(want)) return selectedPaths;
  return new Set([want]);
}

/** True when a selected entity is missing from the currently filtered rows. */
export function entityHiddenByActiveFilter(selectedPath, filterActive, rows) {
  const want = normalizePath(selectedPath);
  if (!want || !filterActive) return false;
  return !(rows || []).some((row) => normalizePath(row?.file_path) === want);
}

/** Project to open-focus when revealing a ticket; catalog stays catalog. */
export function ticketOpenFocusForReveal(filePath, openedProjectPath) {
  return projectFocusForTicketOpen(filePath, openedProjectPath);
}

/**
 * Project to open-focus when revealing a case.
 * From catalog, keep catalog. From another project, switch.
 */
export function caseProjectOpenFocus(filePath, openedProjectPath) {
  const parent = getParentDirectoryPath(filePath) || filePath;
  const project = projectPathFromDirectory(parent);
  if (!openedProjectPath || !project) return null;
  if (normalizePath(openedProjectPath) === normalizePath(project)) return null;
  return project;
}

/**
 * Folder to open-focus when revealing a wiki page that sits outside the current folder.
 * Catalog (`openedFolderPath` empty) stays catalog.
 */
export function wikiOpenFocusForPage(filePath, openedFolderPath) {
  if (!openedFolderPath || openedFolderPath === WIKI_ROOT) return null;
  const folderPath = wikiFolderFromPath(filePath);
  if (!folderPath) return null;
  if (pathIsUnderOrEqual(filePath, openedFolderPath) || pathIsUnderOrEqual(folderPath, openedFolderPath)) {
    return null;
  }
  return folderPath === WIKI_ROOT ? null : folderPath;
}

/**
 * Release/project focus for a linked ticket.
 * Catalog stays catalog. An open release that does not contain the ticket switches to that release.
 */
export function releaseFocusForLinkedTicket({
  openedProjectName = null,
  openedReleaseId = null,
  ticketReleaseId = null,
} = {}) {
  const releaseId = String(ticketReleaseId || "").trim();
  const parsed = parseReleaseId(releaseId);
  if (!parsed) return null;
  if (!openedProjectName && !openedReleaseId) return null;
  if (openedReleaseId && openedReleaseId !== releaseId) {
    return { projectName: parsed.project, releaseId };
  }
  if (openedProjectName && openedProjectName !== parsed.project) {
    return { projectName: parsed.project, releaseId: openedReleaseId ? releaseId : null };
  }
  return null;
}

/**
 * How to reveal a run in the navigator.
 * `catalog` keeps the run list and expands; `switch` opens the target run.
 */
export function runFocusForReveal(openedRunId, targetRunId) {
  const target = String(targetRunId || "").trim();
  if (!target) return "none";
  const opened = String(openedRunId || "").trim();
  if (!opened) return "catalog";
  if (opened === target) return "already";
  return "switch";
}

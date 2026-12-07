import { openPath } from "@tauri-apps/plugin-opener";
import { isTauri } from "./tauriEnv";

function normalizeForCompare(path) {
  return String(path || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+$/, "")
    .toLowerCase();
}

function isHtmlPath(path) {
  const lower = String(path || "").trim().toLowerCase();
  return lower.endsWith(".html") || lower.endsWith(".htm");
}

/**
 * True if `absPath` is under `resultsRoot` (after normalizing separators).
 * Rejects `..` segments in the absolute path string.
 */
export function isPathUnderResultsRoot(absPath, resultsRoot) {
  const root = normalizeForCompare(resultsRoot);
  const abs = normalizeForCompare(absPath);
  if (!root || !abs) return false;
  if (abs.split("/").includes("..")) return false;
  return abs === root || abs.startsWith(`${root}/`);
}

/**
 * Open a local HTML report with the OS default browser (desktop Tauri only).
 * Hardened: HTML extension only, and path must stay under resultsRoot.
 *
 * @param {string} absPath
 * @param {{ resultsRoot?: string | null }} [opts]
 */
export async function openLocalHtmlFile(absPath, { resultsRoot = null } = {}) {
  const trimmed = String(absPath || "").trim();
  if (!trimmed) {
    throw new Error("Missing HTML path");
  }
  if (!isHtmlPath(trimmed)) {
    throw new Error("Only HTML report files can be opened this way");
  }
  if (resultsRoot && !isPathUnderResultsRoot(trimmed, resultsRoot)) {
    throw new Error("HTML path is outside the results folder");
  }
  if (!isTauri()) {
    throw new Error("Opening local HTML requires the desktop app");
  }
  await openPath(trimmed);
}

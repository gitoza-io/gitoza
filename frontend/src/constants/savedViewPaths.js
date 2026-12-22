export const SAVED_VIEWS_PREFIX = ".gitoza/views/";

function normalizeRepoPath(path) {
  return (path || "").replace(/\\/g, "/");
}

/** True when path is a team saved-view Markdown file. */
export function isSavedViewPath(path) {
  const fp = normalizeRepoPath(path);
  if (!fp.startsWith(SAVED_VIEWS_PREFIX)) return false;
  const rest = fp.slice(SAVED_VIEWS_PREFIX.length);
  if (!rest || rest.includes("/") || rest.startsWith(".")) return false;
  return /\.md$/i.test(rest);
}

export function savedViewIdFromPath(path) {
  if (!isSavedViewPath(path)) return null;
  const base = normalizeRepoPath(path).split("/").pop() || "";
  return base.replace(/\.md$/i, "") || null;
}

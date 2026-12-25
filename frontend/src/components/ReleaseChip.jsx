import { useEffect, useState } from "react";
import { MetadataFieldRead } from "./MetadataField";
import { formatReleaseLabel, resolveReleaseById } from "../utils/releaseLinks";

/**
 * Display content for a release soft-id (navigate when resolved).
 * Use inside MetadataLinkEditChip or as a labeled MetadataFieldRead.
 */
export function ReleaseLinkContent({
  releaseId,
  repoSlug,
  onNavigateToRelease = null,
}) {
  const [row, setRow] = useState(undefined);
  const id = (releaseId || "").trim();

  useEffect(() => {
    if (!id || !repoSlug) {
      setRow(null);
      return undefined;
    }
    let cancelled = false;
    resolveReleaseById(repoSlug, id).then((r) => {
      if (!cancelled) setRow(r);
    });
    return () => {
      cancelled = true;
    };
  }, [id, repoSlug]);

  if (!id) {
    return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
  }

  const resolved = row && row.release_id;
  const loading = row === undefined;
  const label = resolved ? formatReleaseLabel(row) : id;

  if (resolved && onNavigateToRelease) {
    return (
      <button
        type="button"
        onClick={() => onNavigateToRelease(id)}
        className="max-w-[14rem] truncate text-xs leading-tight text-indigo-600 underline decoration-indigo-400/60 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
      >
        {label}
      </button>
    );
  }

  return (
    <span
      className={`max-w-[14rem] truncate text-xs leading-tight ${
        loading
          ? "text-slate-400"
          : resolved
            ? "text-slate-800 dark:text-slate-100"
            : "font-mono text-amber-700 dark:text-amber-400"
      }`}
    >
      {label}
    </span>
  );
}

/**
 * Read-only release metadata chip (view surfaces).
 */
export default function ReleaseChip({
  releaseId,
  repoSlug,
  onNavigateToRelease = null,
  showLabel = true,
}) {
  const id = (releaseId || "").trim();
  if (!id) return null;

  const content = (
    <ReleaseLinkContent
      releaseId={id}
      repoSlug={repoSlug}
      onNavigateToRelease={onNavigateToRelease}
    />
  );

  if (showLabel) {
    return <MetadataFieldRead label="Release">{content}</MetadataFieldRead>;
  }
  return content;
}

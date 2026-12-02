import { useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Clock, CloudDownload, FolderOpen, X } from "lucide-react";

/**
 * Search-style results-root path bar: type absolute path, Browse, Storage, or Recent.
 *
 * @param {{
 *   initialPath?: string | null;
 *   storagePath?: string | null;
 *   recentPaths?: string[];
 *   onApply: (path: string) => Promise<void> | void;
 *   onClose: () => void;
 * }} props
 */
function JunitResultsPathBar({
  initialPath = null,
  storagePath = null,
  recentPaths = [],
  onApply,
  onClose,
}) {
  const [draft, setDraft] = useState(initialPath || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const storage = (storagePath || "").trim() || null;
  const filter = draft.trim().toLowerCase();

  const recent = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const raw of recentPaths) {
      const p = (raw || "").trim();
      if (!p) continue;
      const key = p.replace(/[/\\]+$/, "").toLowerCase();
      if (storage && key === storage.replace(/[/\\]+$/, "").toLowerCase()) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      if (filter && !p.toLowerCase().includes(filter)) continue;
      out.push(p);
    }
    return out;
  }, [recentPaths, storage, filter]);

  const showStorage =
    Boolean(storage) && (!filter || storage.toLowerCase().includes(filter));

  const applyPath = async (path) => {
    const trimmed = (path || "").trim();
    if (!trimmed) {
      setError("Enter a folder path");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onApply?.(trimmed);
    } catch (err) {
      setError(err?.message || String(err) || "Failed to set results folder");
    } finally {
      setBusy(false);
    }
  };

  const handleBrowse = async () => {
    if (busy) return;
    setError("");
    try {
      const defaultPath = draft.trim() || initialPath || storage || undefined;
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Open JUnit results folder",
        ...(defaultPath ? { defaultPath } : {}),
      });
      if (!selected || typeof selected !== "string") return;
      setDraft(selected);
      await applyPath(selected);
    } catch (err) {
      setError(err?.message || String(err) || "Failed to browse for folder");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose?.();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      void applyPath(draft);
    }
  };

  return (
    <div className="relative z-30 flex flex-col gap-1.5 border-b border-slate-200 px-2 py-2 dark:border-slate-700">
      <div className="relative">
        <FolderOpen className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          ref={inputRef}
          type="text"
          value={draft}
          disabled={busy}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={handleKeyDown}
          placeholder="Absolute path to JUnit results folder"
          aria-label="Results folder path"
          className="w-full rounded border border-border bg-input py-1.5 pl-7 pr-[4.75rem] font-mono text-sm text-ink outline-none placeholder:font-sans placeholder:text-muted focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
        />
        <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {draft.trim() ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setDraft("");
                setError("");
                inputRef.current?.focus();
              }}
              className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-slate-100 hover:text-ink dark:hover:bg-slate-700 dark:hover:text-slate-200"
              aria-label="Clear path"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBrowse()}
            className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-ink disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label="Browse for folder"
          >
            Browse
          </button>
        </div>
      </div>

      {error ? (
        <p className="px-0.5 text-[11px] text-red-600 dark:text-red-400">{error}</p>
      ) : null}

      {showStorage || recent.length > 0 ? (
        <ul className="max-h-48 space-y-0.5 overflow-y-auto py-0.5" role="listbox">
          {showStorage ? (
            <li role="option">
              <button
                type="button"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void applyPath(storage)}
                title="Storage Sync local results or Import cache"
                className="flex w-full items-start gap-2 rounded border border-indigo-200/80 bg-list-selected px-2 py-1.5 text-left transition hover:bg-indigo-50/80 disabled:opacity-40 dark:border-indigo-800/60 dark:hover:bg-indigo-950/40"
              >
                <CloudDownload className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-ink dark:text-slate-100">
                    Storage
                  </span>
                  <span className="block truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {storage}
                  </span>
                </span>
              </button>
            </li>
          ) : null}
          {recent.map((p) => (
            <li key={p} role="option">
              <button
                type="button"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void applyPath(p)}
                title={p}
                className="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-sm text-ink transition hover:bg-slate-50 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Clock className="h-3.5 w-3.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{p}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default JunitResultsPathBar;

import { ChevronDown, ChevronUp, X } from "lucide-react";

/**
 * Compact in-panel find bar (Ctrl/Cmd+F).
 */
function DetailFindBar({
  query,
  onQueryChange,
  matchIndex = 0,
  matchCount = 0,
  onNext,
  onPrev,
  onClose,
  inputRef = null,
  onInputKeyDown,
}) {
  const countLabel =
    !query.trim() ? "" : matchCount === 0 ? "0 / 0" : `${matchIndex + 1} / ${matchCount}`;

  return (
    <div
      data-gitoza-find-bar="1"
      className="mb-2 flex shrink-0 items-center gap-1.5 rounded-ui border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900/60"
    >
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => onQueryChange?.(e.target.value)}
        onKeyDown={onInputKeyDown}
        placeholder="Find in panel…"
        aria-label="Find in panel"
        className="min-w-0 flex-1 rounded border border-border bg-input px-2 py-1 text-sm text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-1 focus:ring-primary"
      />
      <span className="shrink-0 tabular-nums text-[11px] text-muted dark:text-slate-400">
        {countLabel}
      </span>
      <button
        type="button"
        onClick={onPrev}
        disabled={matchCount === 0}
        className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-200/80 disabled:opacity-40 dark:hover:bg-slate-800"
        aria-label="Previous match"
      >
        <ChevronUp className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={matchCount === 0}
        className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-200/80 disabled:opacity-40 dark:hover:bg-slate-800"
        aria-label="Next match"
      >
        <ChevronDown className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-200/80 dark:hover:bg-slate-800"
        aria-label="Close find"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export default DetailFindBar;

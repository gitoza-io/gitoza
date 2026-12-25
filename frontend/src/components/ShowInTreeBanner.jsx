/**
 * Shown when a linked entity is open in the detail panel but hidden by the current tree filter.
 */
export default function ShowInTreeBanner({ onShow }) {
  if (typeof onShow !== "function") return null;
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-900/40 dark:text-amber-100">
      <span>This item is hidden by the current filter.</span>
      <button
        type="button"
        onClick={onShow}
        className="shrink-0 rounded px-1.5 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-slate-800"
      >
        Show in tree
      </button>
    </div>
  );
}

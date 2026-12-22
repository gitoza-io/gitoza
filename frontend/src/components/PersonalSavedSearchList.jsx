import { Star, X } from "lucide-react";
import { formatPersonalSavedSearchLabel } from "../utils/personalSavedSearchLabel";

/**
 * Personal saved searches shown under the query bar.
 */
export default function PersonalSavedSearchList({
  saves = [],
  chips = [],
  searchKeys = [],
  onApply,
  onSave,
  onRemove,
}) {
  const canSave = Array.isArray(chips) && chips.length > 0;

  return (
    <div className="border-b border-slate-200 px-2 py-1.5 dark:border-slate-700">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
          <Star className="h-3 w-3" />
          Saved searches
        </p>
        {canSave ? (
          <button
            type="button"
            className="text-[11px] font-medium text-ink hover:underline"
            onClick={() => onSave?.(chips)}
          >
            Save current
          </button>
        ) : null}
      </div>
      {saves.length === 0 ? (
        <p className="px-0.5 text-[11px] text-muted">No personal saves yet.</p>
      ) : (
        <ul className="space-y-0.5">
          {saves.map((item) => {
            const label = formatPersonalSavedSearchLabel(item.chips, searchKeys);
            return (
              <li key={item.id} className="flex items-center gap-1">
                <button
                  type="button"
                  title={label}
                  onClick={() => onApply?.(item.chips)}
                  className="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left text-xs text-ink hover:bg-list-hover"
                >
                  {label}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${label}`}
                  onClick={() => onRemove?.(item.id)}
                  className="rounded p-0.5 text-muted hover:text-ink"
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

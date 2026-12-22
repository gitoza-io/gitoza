import { Star, X } from "lucide-react";
import {
  formatPersonalSavedSearchLabel,
  personalSavedSearchLabelParts,
} from "../utils/personalSavedSearchLabel";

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
            const parts = personalSavedSearchLabelParts(item.chips, searchKeys);
            return (
              <li key={item.id} className="group relative">
                <button
                  type="button"
                  title={label}
                  onClick={() => onApply?.(item.chips)}
                  className="w-full min-w-0 truncate rounded py-1 pl-1.5 pr-6 text-left text-xs hover:bg-list-hover"
                >
                  {parts.map((part, idx) => (
                    <span key={`${part.keyLabel}-${part.valueLabel}-${idx}`}>
                      {idx > 0 ? <span className="text-muted"> · </span> : null}
                      <span className="text-muted">{part.keyLabel}:</span>{" "}
                      <span className="font-medium text-ink">{part.valueLabel}</span>
                    </span>
                  ))}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove?.(item.id);
                  }}
                  className="absolute right-0.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 opacity-0 transition hover:bg-slate-100 hover:text-rose-600 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 dark:hover:bg-slate-800 dark:hover:text-rose-400"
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

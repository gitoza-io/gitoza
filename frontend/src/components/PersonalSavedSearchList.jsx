import { useState } from "react";
import { Star, X } from "lucide-react";

/**
 * Personal named searches shown under the query bar.
 */
export default function PersonalSavedSearchList({
  saves = [],
  chips = [],
  onApply,
  onSave,
  onRemove,
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const canSave = Array.isArray(chips) && chips.length > 0;

  const submit = () => {
    if (!onSave?.(name, chips)) return;
    setName("");
    setNaming(false);
  };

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
            onClick={() => setNaming((v) => !v)}
          >
            Save current
          </button>
        ) : null}
      </div>
      {naming ? (
        <div className="mb-1.5 flex items-center gap-1">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
              if (e.key === "Escape") setNaming(false);
            }}
            placeholder="Name this search"
            aria-label="Saved search name"
            className="min-w-0 flex-1 rounded border border-border bg-input px-2 py-1 text-xs text-ink outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={submit}
            className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white"
          >
            Save
          </button>
        </div>
      ) : null}
      {saves.length === 0 ? (
        <p className="px-0.5 text-[11px] text-muted">No personal saves yet.</p>
      ) : (
        <ul className="space-y-0.5">
          {saves.map((item) => (
            <li key={item.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onApply?.(item.chips)}
                className="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left text-xs text-ink hover:bg-list-hover"
              >
                {item.name}
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.name}`}
                onClick={() => onRemove?.(item.id)}
                className="rounded p-0.5 text-muted hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

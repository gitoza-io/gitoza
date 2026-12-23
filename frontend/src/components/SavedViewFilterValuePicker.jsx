import { useEffect, useMemo, useRef, useState } from "react";
import { SORT_OPTION_ROW_CLASS } from "./SortDropdown";
import {
  METADATA_EDIT_INPUT_CLS,
  METADATA_EDIT_INPUT_DEFAULT_CLS,
} from "./MetadataField";
import SavedViewFilterValueLabel from "./SavedViewFilterValueLabel";
import { getTagColorClass } from "../utils/tagColor";
import {
  resolveSavedViewFilterDraft,
  savedViewFilterAllowsFreeValue,
  savedViewFilterDisplayValue,
  savedViewFilterValueIsMulti,
  savedViewFilterValueNeedsList,
  savedViewFilterValueOptions,
  savedViewFilterValueSuggestions,
} from "../utils/savedViewFilterValue";

export default function SavedViewFilterValuePicker({
  keyDef = null,
  value = "",
  filterOptions = {},
  projectOptions = [],
  onChange,
  close,
}) {
  const multi = savedViewFilterValueIsMulti(keyDef);
  const needsList = savedViewFilterValueNeedsList(keyDef);
  const selectedTags = multi
    ? (Array.isArray(value) ? value : []).map((t) => String(t).trim()).filter(Boolean)
    : [];
  const initialDraft = multi ? "" : savedViewFilterDisplayValue(keyDef, value);
  const [draft, setDraft] = useState(initialDraft);
  const [searching, setSearching] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef(null);

  const options = useMemo(
    () => savedViewFilterValueOptions({ keyDef, filterOptions, projectOptions }),
    [keyDef, filterOptions, projectOptions],
  );
  const suggestions = useMemo(
    () =>
      needsList
        ? savedViewFilterValueSuggestions({
            draft: searching ? draft : "",
            options,
            selectedValues: selectedTags,
          })
        : [],
    [needsList, searching, draft, options, selectedTags],
  );

  useEffect(() => {
    setHighlight(0);
  }, [draft, suggestions.length]);

  const commitSingle = (next) => {
    onChange?.(next);
    close?.();
  };

  const addTag = (tag) => {
    const next = String(tag ?? "").trim();
    if (!next) return;
    if (selectedTags.some((t) => t.toLowerCase() === next.toLowerCase())) {
      setDraft("");
      setSearching(false);
      return;
    }
    onChange?.([...selectedTags, next]);
    setDraft("");
    setSearching(false);
    inputRef.current?.focus?.();
  };

  const applyDraft = () => {
    if (multi) {
      if (draft.trim() && suggestions[highlight]) {
        addTag(suggestions[highlight].value);
        return;
      }
      if (draft.trim()) addTag(draft);
      return;
    }
    if (!draft.trim()) {
      if (savedViewFilterAllowsFreeValue(keyDef) || !String(value ?? "").trim()) {
        commitSingle("");
        return;
      }
      close?.();
      return;
    }
    if (needsList && suggestions[highlight] && searching) {
      commitSingle(suggestions[highlight].value);
      return;
    }
    const resolved = resolveSavedViewFilterDraft({
      draft,
      keyDef,
      options,
      filterOptions,
    });
    if (resolved == null) return;
    commitSingle(resolved);
  };

  return (
    <div className="min-w-[11rem]">
      {multi && selectedTags.length ? (
        <div className="mb-1.5 flex flex-wrap items-center gap-1">
          {selectedTags.map((tag) => (
            <span
              key={tag}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${getTagColorClass(tag)}`}
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                className="text-[10px] leading-none opacity-70 hover:opacity-100"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange?.(selectedTags.filter((t) => t !== tag))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <input
        ref={inputRef}
        type="text"
        value={draft}
        aria-label="Filter value"
        aria-autocomplete={needsList ? "list" : "none"}
        aria-expanded={suggestions.length > 0}
        placeholder={multi ? "Add tag…" : needsList ? "Search or select…" : "Type a value…"}
        spellCheck={false}
        className={`${METADATA_EDIT_INPUT_CLS} ${METADATA_EDIT_INPUT_DEFAULT_CLS} w-full max-w-none`}
        onChange={(e) => {
          setDraft(e.target.value);
          setSearching(true);
        }}
        onBlur={() => {
          if (multi) return;
          if (!searching) {
            close?.();
            return;
          }
          if (!draft.trim()) {
            if (savedViewFilterAllowsFreeValue(keyDef) || !String(value ?? "").trim()) {
              onChange?.("");
            }
            close?.();
            return;
          }
          const resolved = resolveSavedViewFilterDraft({
            draft,
            keyDef,
            options,
            filterOptions,
          });
          if (resolved == null) {
            close?.();
            return;
          }
          onChange?.(resolved);
          close?.();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && suggestions.length) {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, suggestions.length - 1));
            return;
          }
          if (e.key === "ArrowUp" && suggestions.length) {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            applyDraft();
            return;
          }
          if (e.key === "Escape") {
            e.preventDefault();
            close?.();
          }
        }}
      />
      {needsList && suggestions.length ? (
        <ul role="listbox" className="mt-1 flex max-h-40 flex-col overflow-y-auto" aria-label="Filter values">
          {suggestions.map((item, idx) => (
            <li key={`${item.value}-${idx}`} role="option" aria-selected={idx === highlight}>
              <button
                type="button"
                className={`${SORT_OPTION_ROW_CLASS} ${idx === highlight ? "bg-list-hover" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (multi) addTag(item.value);
                  else commitSingle(item.value);
                }}
              >
                <span className="min-w-0 flex-1 truncate">
                  <SavedViewFilterValueLabel visual={item} label={item.label} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : !needsList ? (
        <p className="mt-1 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          Type a value and press Enter
        </p>
      ) : null}
    </div>
  );
}

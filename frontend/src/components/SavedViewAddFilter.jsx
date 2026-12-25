import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import ToolbarPopover from "./ToolbarPopover";
import { SORT_OPTION_ROW_CLASS } from "./SortDropdown";
import {
  METADATA_CHIP_EDITING_CLS,
  METADATA_CHIP_INTERACTIVE_CLS,
  METADATA_EDIT_INPUT_CLS,
  METADATA_EDIT_INPUT_DEFAULT_CLS,
  METADATA_LABEL_CLS,
  METADATA_POPOVER_PANEL_CLS,
  METADATA_VALUE_ADD_CLS,
  METADATA_VALUE_SLOT_CLS,
} from "./MetadataField";
import {
  savedViewAddFilterKeyDefs,
  savedViewAddFilterKeySuggestions,
  savedViewAddFilterNeedsValueList,
  savedViewAddFilterValueSuggestions,
} from "../utils/savedViewAddFilter";

export default function SavedViewAddFilter({
  items = [],
  searchKeys = [],
  filterOptions = {},
  projectOptions = [],
  onCommit,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [selectedKey, setSelectedKey] = useState(null);
  const [highlight, setHighlight] = useState(0);
  const triggerRef = useRef(null);
  const inputRef = useRef(null);

  const keyDefs = useMemo(
    () => savedViewAddFilterKeyDefs(items, searchKeys),
    [items, searchKeys],
  );
  const selectedDef = useMemo(
    () => keyDefs.find((k) => k.key === selectedKey) || null,
    [keyDefs, selectedKey],
  );

  const keySuggestions = useMemo(
    () => savedViewAddFilterKeySuggestions(draft, keyDefs),
    [draft, keyDefs],
  );
  const valueSuggestions = useMemo(
    () =>
      savedViewAddFilterValueSuggestions({
        draft,
        keyDef: selectedDef,
        filterOptions,
        projectOptions,
      }),
    [draft, selectedDef, filterOptions, projectOptions],
  );

  const pickingValue = Boolean(selectedDef);
  const showValueList = pickingValue && savedViewAddFilterNeedsValueList(selectedDef);
  const suggestions = pickingValue ? (showValueList ? valueSuggestions : []) : keySuggestions;

  useEffect(() => {
    setHighlight(0);
  }, [draft, selectedKey, open]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const focusInput = () => {
      if (cancelled) return;
      const input = inputRef.current;
      if (!input || typeof input.focus !== "function") return;
      input.focus();
      try {
        const len = String(input.value ?? "").length;
        if (typeof input.setSelectionRange === "function") {
          input.setSelectionRange(0, len);
        } else if (typeof input.select === "function") {
          input.select();
        }
      } catch {
        // ignore non-selectable inputs
      }
    };
    const raf1 = requestAnimationFrame(() => {
      focusInput();
      requestAnimationFrame(focusInput);
    });
    const t0 = window.setTimeout(focusInput, 0);
    const t1 = window.setTimeout(focusInput, 40);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [open, selectedKey]);

  const resetDraft = () => {
    setDraft("");
    setSelectedKey(null);
    setHighlight(0);
  };

  const close = () => {
    setOpen(false);
    resetDraft();
  };

  const chooseKey = (keyDef) => {
    if (!keyDef) return;
    setSelectedKey(keyDef.key);
    setDraft("");
    setHighlight(0);
  };

  const commitValue = (value) => {
    const next = String(value ?? "").trim();
    if (!selectedDef || !next) return;
    onCommit?.(selectedDef.key, next);
    resetDraft();
  };

  const applyHighlight = () => {
    if (!pickingValue) {
      const item = suggestions[highlight];
      if (!item) return;
      const keyDef = keyDefs.find((k) => k.key === item.key);
      chooseKey(keyDef);
      return;
    }
    if (showValueList) {
      const item = suggestions[highlight];
      if (item) commitValue(item.value);
      else if (draft.trim()) commitValue(draft);
      return;
    }
    commitValue(draft);
  };

  if (!items.length || disabled) return null;

  return (
    <div
      ref={triggerRef}
      className={open ? METADATA_CHIP_EDITING_CLS : METADATA_CHIP_INTERACTIVE_CLS}
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label="Add filter"
      onClick={(e) => {
        e.preventDefault();
        setOpen((prev) => !prev);
        if (open) resetDraft();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen(true);
        }
      }}
    >
      <span className={METADATA_LABEL_CLS}>Add filter</span>
      <div className={`${METADATA_VALUE_SLOT_CLS} gap-0.5`}>
        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className={METADATA_VALUE_ADD_CLS}>Filter</span>
      </div>
      <ToolbarPopover open={open} onClose={close} anchorRef={triggerRef} align="left">
        <div
          className={METADATA_POPOVER_PANEL_CLS}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {selectedDef ? (
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {selectedDef.label}
            </p>
          ) : null}
          <input
            ref={inputRef}
            type="text"
            value={draft}
            aria-label="Key or value"
            aria-autocomplete="list"
            aria-expanded={suggestions.length > 0}
            placeholder="Key or value…"
            spellCheck={false}
            className={`${METADATA_EDIT_INPUT_CLS} ${METADATA_EDIT_INPUT_DEFAULT_CLS} w-full max-w-none`}
            onChange={(e) => setDraft(e.target.value)}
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
                applyHighlight();
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                close();
                return;
              }
              if (e.key === "Backspace" && !draft && selectedDef) {
                e.preventDefault();
                setSelectedKey(null);
              }
            }}
          />
          {suggestions.length ? (
            <ul role="listbox" className="mt-1 flex max-h-40 flex-col overflow-y-auto" aria-label="Suggestions">
              {suggestions.map((item, idx) => {
                const label = item.label || item.value || item.key;
                const id = item.key || item.value;
                return (
                  <li key={`${id}-${idx}`} role="option" aria-selected={idx === highlight}>
                    <button
                      type="button"
                      className={`${SORT_OPTION_ROW_CLASS} ${
                        idx === highlight ? "bg-list-hover" : ""
                      }`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (!pickingValue) {
                          chooseKey(keyDefs.find((k) => k.key === item.key));
                        } else {
                          commitValue(item.value);
                        }
                      }}
                    >
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : pickingValue && !showValueList ? (
            <p className="mt-1 px-1 text-[11px] text-slate-500 dark:text-slate-400">
              Type a value and press Enter
            </p>
          ) : null}
        </div>
      </ToolbarPopover>
    </div>
  );
}

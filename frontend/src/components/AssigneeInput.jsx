import { useMemo, useState, useCallback, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { RotateCcw } from "lucide-react";
import {
  filterAssigneeSuggestionsByQuery,
  canonicalAssignee,
} from "../constants/assignee";
import Tooltip from "./Tooltip";

/** Same footprint shape as Release/Parent; names stay proportional (not mono). */
const ASSIGNEE_INPUT_CLS =
  "box-border h-8 min-h-[2rem] rounded border bg-white px-2 py-1 text-xs outline-none focus:ring-1 dark:bg-slate-950";

const ASSIGNEE_SUGGESTION_LIST_CLS =
  "max-h-48 w-full overflow-y-auto rounded-ui border border-slate-200 bg-white text-xs shadow-sm dark:border-slate-600 dark:bg-slate-900";

/**
 * Single-value assignee field with username suggestions.
 * Metadata popovers: plain search + list (Release parity). Clear by emptying the field.
 * Run-case surfaces may pass showClear + clearVariant="reset" for revert-to-run-default.
 */
export default function AssigneeInput({
  value = "",
  onChange,
  suggestions = [],
  placeholder = "—",
  disabled = false,
  className = "",
  inputClassName = "",
  specialOptions = [],
  showClear = false,
  onClear,
  onBlur: onBlurProp,
  clearVariant = "clear",
  clearLabel,
  /** When true, suggestions render under the input (metadata popover); no portal. */
  embedded = false,
}) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [draftBaseline, setDraftBaseline] = useState(value);
  const anchorRef = useRef(null);
  const [dropdownStyle, setDropdownStyle] = useState(null);
  const valueRef = useRef(value);
  const dropdownItemsRef = useRef([]);
  const highlightRef = useRef(0);

  valueRef.current = value;

  const query = (value || "").trim();
  const filteredSuggestions = useMemo(
    () => filterAssigneeSuggestionsByQuery(suggestions, query),
    [query, suggestions],
  );

  const filteredSpecial = useMemo(() => {
    const q = query.toLowerCase();
    return specialOptions.filter((opt) => {
      const label = (opt.label || opt.value || "").toLowerCase();
      const val = (opt.value || "").toLowerCase();
      if (!q) return true;
      return label.includes(q) || val.includes(q);
    });
  }, [query, specialOptions]);

  const dropdownItems = useMemo(() => {
    const items = filteredSpecial.map((opt) => ({
      key: `special:${opt.value}`,
      value: opt.value,
      label: opt.label || opt.value,
    }));
    for (const name of filteredSuggestions) {
      items.push({ key: `user:${name}`, value: name, label: name });
    }
    return items;
  }, [filteredSpecial, filteredSuggestions]);

  dropdownItemsRef.current = dropdownItems;
  highlightRef.current = highlight;

  useEffect(() => {
    setHighlight(0);
  }, [query, dropdownItems.length]);

  const showDropdown = open && focused && dropdownItems.length > 0 && !disabled;
  const isResetAction = clearVariant === "reset" && Boolean(clearLabel);
  // Only when caller opts in (run-case reset). Metadata omits showClear → no ×.
  const showTrailingClear = Boolean(showClear) && Boolean(value) && !disabled;

  const updateDropdownPosition = useCallback(() => {
    if (embedded || !anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    setDropdownStyle({
      position: "fixed",
      top: rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 12 * 16),
      zIndex: 50,
    });
  }, [embedded]);

  useEffect(() => {
    if (embedded || !showDropdown) {
      setDropdownStyle(null);
      return;
    }
    updateDropdownPosition();
    window.addEventListener("resize", updateDropdownPosition);
    window.addEventListener("scroll", updateDropdownPosition, true);
    return () => {
      window.removeEventListener("resize", updateDropdownPosition);
      window.removeEventListener("scroll", updateDropdownPosition, true);
    };
  }, [embedded, showDropdown, updateDropdownPosition]);

  const pick = useCallback(
    (name) => {
      onChange?.(name);
      setOpen(false);
      setHighlight(0);
      // Blur so popover parents (MetadataInlineEditChip) can return to view mode.
      requestAnimationFrame(() => {
        const input = anchorRef.current?.querySelector?.("input");
        input?.blur?.();
      });
    },
    [onChange],
  );

  const revertDraft = useCallback(() => {
    onChange?.(draftBaseline);
    setOpen(false);
    setHighlight(0);
  }, [draftBaseline, onChange]);

  const handleClearClick = useCallback(() => {
    if (onClear) onClear();
    else onChange?.("");
  }, [onClear, onChange]);

  const actionAriaLabel = isResetAction ? clearLabel : "Clear assignee";

  const actionButton = (
    <button
      type="button"
      onClick={handleClearClick}
      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
      aria-label={actionAriaLabel}
    >
      {isResetAction ? (
        <RotateCcw className="h-3 w-3" aria-hidden />
      ) : (
        <span className="px-0.5 text-[10px] leading-none">×</span>
      )}
    </button>
  );

  const suggestionList = showDropdown ? (
    <ul
      id="assignee-suggestion-list"
      className={`${ASSIGNEE_SUGGESTION_LIST_CLS} ${embedded ? "mt-1.5" : ""}`}
      style={embedded ? undefined : { ...dropdownStyle, zIndex: 60 }}
      role="listbox"
      {...(embedded ? {} : { "data-gitoza-floating": true })}
    >
      {dropdownItems.map((item, index) => {
        const active = index === highlight;
        return (
          <li key={item.key} role="option" aria-selected={active}>
            <button
              type="button"
              className={`w-full whitespace-nowrap px-2 py-1.5 text-left text-xs ${
                active
                  ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400"
                  : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
              onMouseEnter={() => setHighlight(index)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(item.value)}
            >
              {item.label}
            </button>
          </li>
        );
      })}
    </ul>
  ) : null;

  return (
    <div
      ref={anchorRef}
      className={`relative ${
        embedded ? "w-max min-w-[11rem] max-w-full" : "w-36 shrink-0"
      } ${className}`.trim()}
    >
      <div className={`flex items-center gap-1 ${embedded ? "w-full min-w-[11rem]" : ""}`}>
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange?.(e.target.value);
            setOpen(true);
          }}
          onFocus={(e) => {
            setDraftBaseline(valueRef.current ?? "");
            setFocused(true);
            setOpen(true);
            const el = e.currentTarget;
            const len = String(el.value ?? "").length;
            try {
              el.setSelectionRange(0, len);
            } catch {
              // ignore
            }
          }}
          onBlur={() => {
            setFocused(false);
            setTimeout(() => setOpen(false), 150);
            const canonical = canonicalAssignee(value, suggestions);
            if (canonical !== (value || "")) {
              onChange?.(canonical);
            }
            onBlurProp?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (dropdownItems.length === 0) return;
              setOpen(true);
              setHighlight((i) => (i + 1) % dropdownItems.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              if (dropdownItems.length === 0) return;
              setOpen(true);
              setHighlight((i) => (i - 1 + dropdownItems.length) % dropdownItems.length);
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (showDropdown) {
                const item = dropdownItemsRef.current[highlightRef.current];
                if (item) {
                  pick(item.value);
                  return;
                }
              }
              const canonical = canonicalAssignee(value, suggestions);
              if (canonical !== (value || "")) onChange?.(canonical);
              setOpen(false);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              revertDraft();
            }
          }}
          disabled={disabled}
          placeholder={placeholder}
          className={`${ASSIGNEE_INPUT_CLS} ${
            embedded ? "w-full min-w-0" : "w-36 shrink-0"
          } border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-400/40 dark:border-slate-500 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/30 ${inputClassName}`.trim()}
          aria-autocomplete="list"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? "assignee-suggestion-list" : undefined}
        />
        {showTrailingClear ? (
          isResetAction ? (
            <Tooltip label={clearLabel} placement="bottom">
              {actionButton}
            </Tooltip>
          ) : (
            actionButton
          )
        ) : null}
      </div>
      {embedded
        ? suggestionList
        : suggestionList && dropdownStyle
          ? createPortal(suggestionList, document.body)
          : null}
    </div>
  );
}

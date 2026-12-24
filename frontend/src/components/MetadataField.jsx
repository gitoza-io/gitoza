import { useEffect, useRef, useState } from "react";

function focusAndSelectPopoverInput(root) {
  const input = root?.querySelector?.("input, textarea, select");
  if (!input || typeof input.focus !== "function") return;
  if (input.disabled || input.type === "checkbox" || input.type === "radio") {
    input.focus();
    return;
  }
  input.focus();
  const len = String(input.value ?? "").length;
  try {
    if (typeof input.setSelectionRange === "function") {
      input.setSelectionRange(0, len);
    } else if (typeof input.select === "function") {
      input.select();
    }
  } catch {
    // ignore non-selectable inputs
  }
}

/** After the popover paints (and after child focus/draft state), select the field. */
function useSelectOnEditOpen(editing, panelContentRef) {
  useEffect(() => {
    if (!editing) return undefined;
    let cancelled = false;
    const run = () => {
      if (!cancelled) focusAndSelectPopoverInput(panelContentRef.current);
    };
    const raf1 = requestAnimationFrame(() => {
      run();
      requestAnimationFrame(run);
    });
    const t = window.setTimeout(run, 0);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      window.clearTimeout(t);
    };
  }, [editing, panelContentRef]);
}
import { Check, Pencil } from "lucide-react";
import ToolbarPopover from "./ToolbarPopover";
import {
  SORT_DROPDOWN_CONTAINER_CLASS,
  SORT_OPTION_ROW_CLASS,
} from "./SortDropdown";

/** Idle property cell: no card chrome. */
export const METADATA_CHIP_CLS =
  "inline-flex min-w-[5.5rem] max-w-full flex-col self-stretch gap-0.5 rounded-md border border-transparent bg-transparent px-1.5 py-1 transition-colors";

/** Interactive idle: light hover wash only. */
export const METADATA_CHIP_INTERACTIVE_CLS =
  `${METADATA_CHIP_CLS} group/meta cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/70`;

/** Compact surface while popover is open (light wash, not a heavy edit card). */
export const METADATA_CHIP_EDITING_CLS =
  "inline-flex min-w-[5.5rem] max-w-full flex-col self-stretch gap-0.5 rounded-md border border-transparent bg-slate-100/90 px-1.5 py-1 dark:bg-slate-800/80";

export const METADATA_LABEL_CLS =
  "text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400";

export const METADATA_VALUE_CLS =
  "truncate text-[13px] font-semibold leading-tight";

export const METADATA_VALUE_DEFAULT_CLS = "text-slate-900 dark:text-slate-50";

export const METADATA_VALUE_ADD_CLS =
  "truncate text-[13px] font-medium leading-tight text-slate-400 dark:text-slate-500";

export const METADATA_VALUE_SLOT_CLS =
  "flex min-h-[1.25rem] flex-1 items-center min-w-0";

export const METADATA_EDIT_SLOT_CLS =
  "flex min-h-[2rem] flex-1 items-center min-w-0";

export const METADATA_EDIT_INPUT_CLS =
  "box-border h-8 min-h-[2rem] w-28 min-w-[5rem] max-w-[10rem] rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-400/40 dark:border-slate-500 dark:bg-slate-950 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/30";

export const METADATA_EDIT_INPUT_DEFAULT_CLS = "text-slate-900 dark:text-slate-100";

/** Panel chrome for metadata search/edit popovers (content-sized column). */
export const METADATA_POPOVER_PANEL_CLS =
  `${SORT_DROPDOWN_CONTAINER_CLASS} w-max min-w-[11rem] max-w-[min(18rem,calc(100vw-1.5rem))] p-2`;

const CHECK_SLOT_CLASS = "w-5 shrink-0 flex items-center justify-center";

const EDIT_PENCIL_CLS =
  "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 opacity-0 transition group-hover/meta:opacity-100 group-focus-within/meta:opacity-100 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100";

/**
 * Default empty trigger text for interactive chips (`+ Label`).
 * @param {string} label
 */
export function metadataAddLabel(label) {
  const name = String(label ?? "").trim();
  return name ? `+ ${name}` : "+";
}

function resolveEmptyLabel(label, emptyLabel, emptyDisplay) {
  if (emptyLabel != null) return emptyLabel;
  if (emptyDisplay === "omit") return "";
  if (emptyDisplay === "add" || emptyDisplay == null) return metadataAddLabel(label);
  return String(emptyDisplay);
}

/**
 * Read-only metadata chip: label on top, value or custom content below.
 */
export function MetadataFieldRead({
  label,
  value,
  valueClassName = "",
  title,
  children,
}) {
  if (!label) return null;

  return (
    <div className={METADATA_CHIP_CLS}>
      <span className={METADATA_LABEL_CLS}>{label}</span>
      <div className={METADATA_VALUE_SLOT_CLS}>
        {children ?? (
          <span
            className={`${METADATA_VALUE_CLS} ${valueClassName || METADATA_VALUE_DEFAULT_CLS}`.trim()}
            title={title ?? (typeof value === "string" ? value : undefined)}
          >
            {value}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Editable metadata chip: label on top, control slot below.
 * Prefer MetadataInlineEditChip for display-first fields.
 */
export function MetadataFieldEdit({ label, children, className = "" }) {
  if (!label) return null;

  return (
    <div className={`${METADATA_CHIP_EDITING_CLS} ${className}`.trim()}>
      <span className={METADATA_LABEL_CLS}>{label}</span>
      <div className={METADATA_EDIT_SLOT_CLS}>{children}</div>
    </div>
  );
}

/**
 * Display-first chip shell with optional inline editor (legacy).
 * Prefer MetadataInlineEditChip (popover) for detail panels.
 */
export function MetadataDisplayEditChip({
  label,
  className = "",
  display = null,
  displayClassName = "",
  emptyLabel = null,
  emptyDisplay = "add",
  children = null,
  editing: editingProp = null,
  onEditingChange = null,
  disabled = false,
  clickToEdit = true,
}) {
  const [internalEditing, setInternalEditing] = useState(false);
  const controlled = typeof editingProp === "boolean";
  const editing = controlled ? editingProp : internalEditing;

  const setEditing = (next) => {
    if (disabled) return;
    if (!controlled) setInternalEditing(next);
    onEditingChange?.(next);
  };

  useEffect(() => {
    if (!editing) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setEditing(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editing]);

  if (!label) return null;

  const resolvedEmpty = resolveEmptyLabel(label, emptyLabel, emptyDisplay);

  if (editing) {
    return (
      <div className={`${METADATA_CHIP_EDITING_CLS} ${className}`.trim()}>
        <span className={METADATA_LABEL_CLS}>{label}</span>
        <div className={METADATA_EDIT_SLOT_CLS}>{children}</div>
      </div>
    );
  }

  const chipCls = disabled
    ? METADATA_CHIP_CLS
    : `${METADATA_CHIP_INTERACTIVE_CLS} ${className}`.trim();

  return (
    <div
      className={chipCls}
      role={clickToEdit && !disabled ? "button" : undefined}
      tabIndex={clickToEdit && !disabled ? 0 : undefined}
      onClick={
        clickToEdit && !disabled
          ? (e) => {
              e.preventDefault();
              setEditing(true);
            }
          : undefined
      }
      onKeyDown={
        clickToEdit && !disabled
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setEditing(true);
              }
            }
          : undefined
      }
    >
      <span className={METADATA_LABEL_CLS}>{label}</span>
      <div className={METADATA_VALUE_SLOT_CLS}>
        {display ?? (
          <span
            className={
              resolvedEmpty.startsWith("+")
                ? METADATA_VALUE_ADD_CLS
                : `${METADATA_VALUE_CLS} ${displayClassName || METADATA_VALUE_DEFAULT_CLS}`.trim()
            }
          >
            {resolvedEmpty}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Enum chip: display value, click opens popover listbox (tree-status style).
 */
export function MetadataEnumChip({
  label,
  value,
  options = [],
  onChange,
  valueClassName = "",
  formatDisplay = null,
  disabled = false,
  className = "",
  align = "left",
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const valueKey = String(value ?? "").trim().toLowerCase();
  const active = options.find((o) => o.value === valueKey) ?? options.find((o) => o.value === value);
  const displayText =
    typeof formatDisplay === "function"
      ? formatDisplay(value, active)
      : active?.label ?? value ?? metadataAddLabel(label);
  const ActiveIcon = active?.icon ?? null;

  const handleSelect = (next) => {
    setOpen(false);
    if (next !== valueKey && typeof onChange === "function") onChange(next);
  };

  if (!label) return null;

  return (
    <div
      ref={triggerRef}
      className={`${
        disabled
          ? METADATA_CHIP_CLS
          : open
            ? METADATA_CHIP_EDITING_CLS
            : METADATA_CHIP_INTERACTIVE_CLS
      } ${className}`.trim()}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-label={`${label}: ${displayText}`}
      onClick={(e) => {
        e.preventDefault();
        if (disabled) return;
        setOpen((prev) => !prev);
      }}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen((prev) => !prev);
        }
      }}
    >
      <span className={METADATA_LABEL_CLS}>{label}</span>
      <div className={`${METADATA_VALUE_SLOT_CLS} gap-1.5`}>
        {ActiveIcon ? (
          <ActiveIcon
            className={`h-3.5 w-3.5 shrink-0 ${active?.iconClass || ""}`}
            aria-hidden
            strokeWidth={2}
          />
        ) : null}
        <span
          className={`${METADATA_VALUE_CLS} ${valueClassName || METADATA_VALUE_DEFAULT_CLS}`.trim()}
        >
          {displayText}
        </span>
      </div>
      <ToolbarPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        align={align}
      >
        <div
          className={`${SORT_DROPDOWN_CONTAINER_CLASS} flex min-w-[9.5rem] flex-col`}
          role="listbox"
          aria-label={`Set ${label}`}
        >
          {options.map((opt) => {
            const isActive = opt.value === valueKey || opt.value === value;
            const OptIcon = opt.icon ?? null;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect(opt.value);
                }}
                className={SORT_OPTION_ROW_CLASS}
              >
                <span className={CHECK_SLOT_CLASS} aria-hidden>
                  {isActive ? (
                    <Check className="h-4 w-4 text-ink dark:text-slate-100" />
                  ) : null}
                </span>
                {OptIcon ? (
                  <OptIcon
                    className={`h-3.5 w-3.5 shrink-0 ${opt.iconClass || ""}`}
                    aria-hidden
                    strokeWidth={2}
                  />
                ) : null}
                <span
                  className={`min-w-0 flex-1 truncate ${opt.labelClass || ""}`.trim()}
                >
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </ToolbarPopover>
    </div>
  );
}

/**
 * Display-first chip: click opens a search/edit popover (same pattern as enum chips).
 * Idle chip stays borderless; no inline highlighted edit frame.
 */
export function MetadataInlineEditChip({
  label,
  className = "",
  display = null,
  displayClassName = "",
  emptyLabel = null,
  emptyDisplay = "add",
  disabled = false,
  children,
  editing: editingProp = null,
  onEditingChange = null,
  align = "auto",
}) {
  const [internalEditing, setInternalEditing] = useState(false);
  const triggerRef = useRef(null);
  const panelContentRef = useRef(null);
  const controlled = typeof editingProp === "boolean";
  const editing = controlled ? editingProp : internalEditing;
  const setEditing = (next) => {
    if (disabled) return;
    if (!controlled) setInternalEditing(next);
    onEditingChange?.(next);
  };

  const resolvedEmpty = resolveEmptyLabel(label, emptyLabel, emptyDisplay);

  useSelectOnEditOpen(editing, panelContentRef);

  if (!label) return null;

  const close = () => setEditing(false);

  return (
    <div
      ref={triggerRef}
      className={`${
        disabled
          ? METADATA_CHIP_CLS
          : editing
            ? METADATA_CHIP_EDITING_CLS
            : METADATA_CHIP_INTERACTIVE_CLS
      } ${className}`.trim()}
      role={disabled ? undefined : "button"}
      tabIndex={disabled ? -1 : 0}
      aria-haspopup="dialog"
      aria-expanded={editing}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        if (disabled) return;
        setEditing(true);
      }}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setEditing(true);
        }
      }}
    >
      <span className={METADATA_LABEL_CLS}>{label}</span>
      <div className={METADATA_VALUE_SLOT_CLS}>
        {display ?? (
          <span
            className={
              resolvedEmpty.startsWith("+")
                ? METADATA_VALUE_ADD_CLS
                : `${METADATA_VALUE_CLS} ${displayClassName || METADATA_VALUE_DEFAULT_CLS}`.trim()
            }
          >
            {resolvedEmpty}
          </span>
        )}
      </div>
      <ToolbarPopover
        open={editing}
        onClose={close}
        anchorRef={triggerRef}
        align={align}
      >
        <div
          ref={panelContentRef}
          className={METADATA_POPOVER_PANEL_CLS}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {typeof children === "function" ? children({ close }) : children}
        </div>
      </ToolbarPopover>
    </div>
  );
}

/**
 * Link field: primary content navigates; pencil / empty + opens search popover.
 */
export function MetadataLinkEditChip({
  label,
  className = "",
  linkContent = null,
  emptyLabel = null,
  emptyDisplay = "add",
  hasValue = false,
  disabled = false,
  children,
  editing: editingProp = null,
  onEditingChange = null,
  align = "auto",
}) {
  const [internalEditing, setInternalEditing] = useState(false);
  const triggerRef = useRef(null);
  const panelContentRef = useRef(null);
  const controlled = typeof editingProp === "boolean";
  const editing = controlled ? editingProp : internalEditing;
  const setEditing = (next) => {
    if (disabled) return;
    if (!controlled) setInternalEditing(next);
    onEditingChange?.(next);
  };

  const resolvedEmpty = resolveEmptyLabel(label, emptyLabel, emptyDisplay);
  const close = () => setEditing(false);

  useSelectOnEditOpen(editing, panelContentRef);

  if (!label) return null;

  return (
    <div
      ref={triggerRef}
      className={`${
        disabled
          ? METADATA_CHIP_CLS
          : editing
            ? `${METADATA_CHIP_EDITING_CLS} group/meta`
            : `${METADATA_CHIP_CLS} group/meta`
      } ${className}`.trim()}
    >
      <span className={METADATA_LABEL_CLS}>{label}</span>
      <div className={`${METADATA_VALUE_SLOT_CLS} w-fit max-w-full gap-1`}>
        <div className="inline-flex min-w-0 max-w-full items-center">
          {hasValue ? (
            linkContent
          ) : (
            <button
              type="button"
              disabled={disabled}
              className={`${METADATA_VALUE_ADD_CLS} hover:text-slate-600 dark:hover:text-slate-300`}
              onClick={(e) => {
                e.stopPropagation();
                if (!disabled) setEditing(true);
              }}
            >
              {resolvedEmpty}
            </button>
          )}
        </div>
        {!disabled && hasValue ? (
          <button
            type="button"
            className={EDIT_PENCIL_CLS}
            aria-label={`Edit ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              setEditing(true);
            }}
          >
            <Pencil className="h-3 w-3" aria-hidden />
          </button>
        ) : null}
      </div>
      <ToolbarPopover
        open={editing}
        onClose={close}
        anchorRef={triggerRef}
        align={align}
      >
        <div
          ref={panelContentRef}
          className={METADATA_POPOVER_PANEL_CLS}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {typeof children === "function" ? children({ close }) : children}
        </div>
      </ToolbarPopover>
    </div>
  );
}

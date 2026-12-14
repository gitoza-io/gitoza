import { useEffect, useRef, useState } from "react";

const TITLE_DISPLAY_CLS =
  "min-w-0 flex-1 cursor-text rounded-md px-1 -mx-1 text-lg font-semibold leading-snug text-slate-900 hover:bg-slate-100/80 dark:text-slate-100 dark:hover:bg-slate-800/70";

const TITLE_INPUT_CLS =
  "min-w-0 flex-1 rounded-md border-0 bg-transparent px-1 -mx-1 text-lg font-semibold leading-snug text-slate-900 outline-none ring-2 ring-indigo-400/50 placeholder:text-slate-300 dark:text-slate-100 dark:placeholder:text-slate-600";

/**
 * Plain typography title that expands to an input on click/focus.
 * Enter blurs (commit via controlled value); Esc restores previous value.
 */
export default function DetailPlainTitle({
  value = "",
  onChange,
  placeholder = "Untitled",
  inputRef: inputRefProp = null,
  autoFocus = false,
  disabled = false,
  "aria-label": ariaLabel = "Title",
}) {
  const [editing, setEditing] = useState(false);
  const localRef = useRef(null);
  const inputRef = inputRefProp || localRef;
  const revertRef = useRef(value);

  useEffect(() => {
    if (!autoFocus || disabled) return undefined;
    setEditing(true);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.select();
        }
      });
    });
    return () => cancelAnimationFrame(id);
  }, [autoFocus, disabled, inputRef]);

  useEffect(() => {
    if (editing) return;
    revertRef.current = value;
  }, [value, editing]);

  if (disabled) {
    return (
      <h2 className={`${TITLE_DISPLAY_CLS} cursor-default hover:bg-transparent`}>
        {(value || "").trim() || placeholder}
      </h2>
    );
  }

  if (!editing) {
    return (
      <h2
        className={TITLE_DISPLAY_CLS}
        tabIndex={0}
        role="button"
        aria-label={ariaLabel}
        onClick={() => {
          revertRef.current = value;
          setEditing(true);
          requestAnimationFrame(() => {
            const el = inputRef.current;
            if (el) {
              el.focus();
              el.select();
            }
          });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            revertRef.current = value;
            setEditing(true);
          }
        }}
      >
        {(value || "").trim() || (
          <span className="font-medium text-slate-300 dark:text-slate-600">{placeholder}</span>
        )}
      </h2>
    );
  }

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      aria-label={ariaLabel}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => onChange?.(e.target.value)}
      onBlur={() => setEditing(false)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          onChange?.(revertRef.current);
          setEditing(false);
        }
      }}
      className={TITLE_INPUT_CLS}
    />
  );
}

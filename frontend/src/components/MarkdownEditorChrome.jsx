import { useCallback } from "react";
import { Eye, Pencil } from "lucide-react";
import Tooltip from "./Tooltip";

const viewEditBtnCls =
  "rounded p-1.5 text-slate-500 transition-opacity hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200";

/**
 * Sticky markdown chrome: View↔Edit on the left, format toolbar (or view rightContent) beside it.
 * Escape exits edit when focus is within this chrome+body group and the event was not already handled.
 *
 * @param {{
 *   isViewMode: boolean,
 *   onToggleViewEdit: () => void,
 *   disabled?: boolean,
 *   toolbar?: React.ReactNode,
 *   rightContent?: React.ReactNode,
 *   stickyAside?: React.ReactNode,
 *   children?: React.ReactNode,
 *   stickyClassName?: string,
 *   className?: string,
 * }} props
 */
export default function MarkdownEditorChrome({
  isViewMode,
  onToggleViewEdit,
  disabled = false,
  toolbar = null,
  rightContent = null,
  stickyAside = null,
  children = null,
  stickyClassName = "sticky top-0 z-20 border-t border-slate-200 bg-white px-3 pt-2 shadow-[0_-2px_0_0_#fff] dark:border-slate-700 dark:bg-slate-900 dark:shadow-[0_-2px_0_0_#0f172a]",
  className = "",
}) {
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key !== "Escape") return;
      if (isViewMode || disabled) return;
      if (e.defaultPrevented) return;
      e.preventDefault();
      onToggleViewEdit?.();
    },
    [disabled, isViewMode, onToggleViewEdit],
  );

  const showViewRight = isViewMode && rightContent;
  const showToolbar = !isViewMode && toolbar;
  const toggleLabel = isViewMode ? "Edit body" : "View body";
  const ToggleIcon = isViewMode ? Pencil : Eye;
  const toggleVisibilityCls = isViewMode
    ? "opacity-40 group-hover/mdchrome:opacity-100 group-focus-within/mdchrome:opacity-100 focus-visible:opacity-100"
    : "opacity-100";

  return (
    <div
      className={`group/mdchrome ${className}`.trim()}
      onKeyDown={handleKeyDown}
    >
      <div className={stickyClassName}>
        {stickyAside}
        <div
          className={`flex items-center gap-1 ${
            isViewMode && !showViewRight ? "border-b border-transparent pb-1" : ""
          }`}
        >
          {typeof onToggleViewEdit === "function" ? (
            <Tooltip label={toggleLabel} placement="bottom">
              <button
                type="button"
                onClick={onToggleViewEdit}
                disabled={disabled}
                aria-label={toggleLabel}
                className={`${viewEditBtnCls} ${toggleVisibilityCls}`}
              >
                <ToggleIcon className="h-4 w-4" aria-hidden />
              </button>
            </Tooltip>
          ) : null}
          {showViewRight ? (
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 border-b border-slate-200 pb-1 dark:border-slate-700">
              {rightContent}
            </div>
          ) : null}
          {showToolbar ? <div className="min-w-0 flex-1">{toolbar}</div> : null}
        </div>
      </div>
      {children}
    </div>
  );
}

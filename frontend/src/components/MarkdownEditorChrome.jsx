import { useCallback } from "react";

/**
 * Sticky markdown chrome: Escape-to-view, group hover for Edit affordance,
 * always shows the unified collapsing toolbar.
 *
 * @param {{
 *   isViewMode: boolean,
 *   onToggleViewEdit: () => void,
 *   disabled?: boolean,
 *   toolbar?: React.ReactNode,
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
  stickyAside = null,
  children = null,
  stickyClassName = "sticky top-0 z-20 border-t border-slate-200 bg-white px-3 pt-1 shadow-[0_-2px_0_0_#fff] dark:border-slate-700 dark:bg-slate-900 dark:shadow-[0_-2px_0_0_#0f172a]",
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

  return (
    <div
      className={`group/mdchrome ${className}`.trim()}
      onKeyDown={handleKeyDown}
    >
      <div className={stickyClassName}>
        {stickyAside}
        {toolbar}
      </div>
      {children}
    </div>
  );
}

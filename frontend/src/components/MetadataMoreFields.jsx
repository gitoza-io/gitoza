import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import ToolbarPopover from "./ToolbarPopover";
import {
  SORT_DROPDOWN_CONTAINER_CLASS,
  SORT_OPTION_ROW_CLASS,
} from "./SortDropdown";
import { METADATA_CHIP_INTERACTIVE_CLS, METADATA_LABEL_CLS } from "./MetadataField";

/**
 * Trailing control listing unset frontmatter fields as + actions.
 *
 * @param {{
 *   items: { id: string, label: string }[],
 *   onSelect: (id: string) => void,
 *   disabled?: boolean,
 * }} props
 */
export default function MetadataMoreFields({ items = [], onSelect, disabled = false }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);

  if (!items.length || disabled) return null;

  return (
    <div ref={triggerRef} className={`${METADATA_CHIP_INTERACTIVE_CLS} justify-center`}>
      <span className={METADATA_LABEL_CLS}>Fields</span>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More fields"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-5 items-center gap-0.5 text-[13px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
        More
      </button>
      <ToolbarPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        align="left"
      >
        <div
          className={`${SORT_DROPDOWN_CONTAINER_CLASS} flex min-w-[10rem] flex-col`}
          role="menu"
          aria-label="Add field"
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={SORT_OPTION_ROW_CLASS}
              onClick={() => {
                setOpen(false);
                onSelect?.(item.id);
              }}
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </ToolbarPopover>
    </div>
  );
}

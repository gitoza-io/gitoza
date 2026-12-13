import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import ToolbarPopover from "./ToolbarPopover";
import {
  SORT_DROPDOWN_CONTAINER_CLASS,
  SORT_OPTION_ROW_CLASS,
} from "./SortDropdown";
import {
  METADATA_CHIP_EDITING_CLS,
  METADATA_CHIP_INTERACTIVE_CLS,
  METADATA_LABEL_CLS,
  METADATA_VALUE_ADD_CLS,
  METADATA_VALUE_SLOT_CLS,
} from "./MetadataField";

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
    <div
      ref={triggerRef}
      className={open ? METADATA_CHIP_EDITING_CLS : METADATA_CHIP_INTERACTIVE_CLS}
      role="button"
      tabIndex={0}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label="More fields"
      onClick={(e) => {
        e.preventDefault();
        setOpen((prev) => !prev);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen((prev) => !prev);
        }
      }}
    >
      <span className={METADATA_LABEL_CLS}>Fields</span>
      <div className={`${METADATA_VALUE_SLOT_CLS} gap-0.5`}>
        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className={METADATA_VALUE_ADD_CLS}>More</span>
      </div>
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
              onClick={(e) => {
                e.stopPropagation();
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

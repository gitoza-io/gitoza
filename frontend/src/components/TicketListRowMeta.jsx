import { useRef, useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  FlaskConical,
  Inbox,
  OctagonAlert,
  Timer,
} from "lucide-react";
import ToolbarPopover from "./ToolbarPopover";
import {
  SORT_DROPDOWN_CONTAINER_CLASS,
  SORT_OPTION_ROW_CLASS,
} from "./SortDropdown";
import { formatAssigneeShort } from "../utils/formatAssigneeShort";
import { formatTicketStatusLabel, TICKET_STATUS_OPTIONS } from "../utils/ticketStatus";
import { RELEASE_STATUS_QUICK_FILTERS } from "../utils/ticketStatusQuickFilter";

const STATUS_ICONS = {
  Inbox,
  Timer,
  FlaskConical,
  OctagonAlert,
  CheckCircle2,
  Ban,
};

const STATUS_VISUAL = Object.fromEntries(
  RELEASE_STATUS_QUICK_FILTERS.map((f) => [f.value, f]),
);
STATUS_VISUAL.cancelled = {
  value: "cancelled",
  label: "Cancelled",
  icon: "Ban",
  iconClass: "text-slate-500 dark:text-slate-400",
};

const CHECK_SLOT_CLASS = "w-5 shrink-0 flex items-center justify-center";

/** Fixed assignee chip (display only); taller to match two-line rows, text centered. */
const ASSIGNEE_CHIP_CLASS =
  "inline-flex h-6 w-[5.25rem] shrink-0 items-center justify-center truncate rounded-ui border px-1.5 text-xs font-medium leading-none";

const STATUS_BTN_CLASS =
  "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-ui border transition duration-150 ease-out hover:scale-105 disabled:pointer-events-none disabled:opacity-50";

/**
 * Trailing ticket row chrome: assignee chip (read-only), then status picker.
 * No hover tooltips / no inline assignee edit — full assignee lives in the detail panel.
 *
 * @param {{
 *   status?: string | null;
 *   assignedTo?: string | null;
 *   disabled?: boolean;
 *   onStatusChange?: (nextStatus: string) => void | Promise<void>;
 * }} props
 */
function TicketListRowMeta({
  status = null,
  assignedTo = null,
  disabled = false,
  onStatusChange = null,
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const triggerRef = useRef(null);

  const statusKey = String(status ?? "open").trim().toLowerCase() || "open";
  const visual = STATUS_VISUAL[statusKey] ?? STATUS_VISUAL.open;
  const Icon = STATUS_ICONS[visual.icon] || Inbox;
  const statusLabel = formatTicketStatusLabel(statusKey) || "Open";
  const assignee = String(assignedTo ?? "").trim();
  const isUnassigned = !assignee;
  const assigneeShort = isUnassigned ? "" : formatAssigneeShort(assignee);
  const canChange = typeof onStatusChange === "function" && !disabled && !busy;

  const handleSelect = async (next) => {
    if (!canChange || next === statusKey) {
      setOpen(false);
      return;
    }
    setOpen(false);
    setBusy(true);
    try {
      await onStatusChange(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {/* Assignee is display-only — clicks bubble so the ticket row selects.
          Unassigned: invisible spacer (same width) so status icons stay aligned. */}
      {isUnassigned ? (
        <span className="inline-flex h-6 w-[5.25rem] shrink-0" aria-hidden />
      ) : (
        <span
          className={`${ASSIGNEE_CHIP_CLASS} border-slate-200/90 bg-white text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100`}
        >
          {assigneeShort}
        </span>
      )}
      <div
        className="relative shrink-0"
        ref={triggerRef}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={!canChange}
          aria-label={`Status: ${statusLabel}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={(e) => {
            e.stopPropagation();
            if (!canChange) return;
            setOpen((prev) => !prev);
          }}
          className={`${STATUS_BTN_CLASS} ${
            open
              ? "border-slate-400 bg-slate-100 dark:border-slate-500 dark:bg-slate-700"
              : "border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-slate-400 dark:hover:bg-slate-700"
          }`}
        >
          <Icon className={`h-4 w-4 ${visual.iconClass}`} aria-hidden strokeWidth={2} />
        </button>
        <ToolbarPopover
          open={open}
          onClose={() => setOpen(false)}
          anchorRef={triggerRef}
          align="right"
        >
          <div
            className={`${SORT_DROPDOWN_CONTAINER_CLASS} flex min-w-[9.5rem] flex-col`}
            role="listbox"
            aria-label="Set ticket status"
          >
            {TICKET_STATUS_OPTIONS.map((opt) => {
              const isActive = opt.value === statusKey;
              const optVisual = STATUS_VISUAL[opt.value] ?? STATUS_VISUAL.open;
              const OptIcon = STATUS_ICONS[optVisual.icon] || Inbox;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  disabled={busy}
                  onClick={() => handleSelect(opt.value)}
                  className={SORT_OPTION_ROW_CLASS}
                >
                  <span className={CHECK_SLOT_CLASS} aria-hidden>
                    {isActive ? (
                      <Check className="h-4 w-4 text-ink dark:text-slate-100" />
                    ) : null}
                  </span>
                  <OptIcon
                    className={`h-3.5 w-3.5 shrink-0 ${optVisual.iconClass}`}
                    aria-hidden
                    strokeWidth={2}
                  />
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </ToolbarPopover>
      </div>
    </div>
  );
}

export default TicketListRowMeta;

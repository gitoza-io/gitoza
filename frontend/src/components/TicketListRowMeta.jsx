import { Inbox, UserRound } from "lucide-react";
import { formatAssigneeShort } from "../utils/formatAssigneeShort";
import { formatTicketStatusLabel } from "../utils/ticketStatus";
import { STATUS_ICONS, STATUS_VISUAL } from "../utils/ticketStatusVisual";

/** Fixed assignee chip (display only); taller to match two-line rows, text centered. */
const ASSIGNEE_CHIP_CLASS =
  "inline-flex h-6 w-[4.25rem] shrink-0 items-center justify-center truncate rounded-ui border px-1 text-xs font-medium leading-none";

const STATUS_BADGE_CLASS =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-ui border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800";

/**
 * Trailing ticket row chrome: assignee chip and status icon (both display-only).
 * Status changes live in the ticket detail panel; tree icons are for standup overview.
 *
 * @param {{
 *   status?: string | null;
 *   assignedTo?: string | null;
 * }} props
 */
function TicketListRowMeta({ status = null, assignedTo = null }) {
  const statusKey = String(status ?? "open").trim().toLowerCase() || "open";
  const visual = STATUS_VISUAL[statusKey] ?? STATUS_VISUAL.open;
  const Icon = STATUS_ICONS[visual.icon] || Inbox;
  const statusLabel = formatTicketStatusLabel(statusKey) || "Open";
  const assignee = String(assignedTo ?? "").trim();
  const isUnassigned = !assignee;
  const assigneeShort = isUnassigned ? "" : formatAssigneeShort(assignee);

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {/* Assignee is display-only — clicks bubble so the ticket row selects.
          Unassigned: muted chip (same width) so status icons stay aligned. */}
      {isUnassigned ? (
        <span
          className={`${ASSIGNEE_CHIP_CLASS} border-dashed border-slate-200/80 bg-transparent text-slate-400 dark:border-slate-600/80 dark:text-slate-500`}
          title="Unassigned"
          aria-label="Unassigned"
        >
          <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden strokeWidth={2} />
        </span>
      ) : (
        <span
          className={`${ASSIGNEE_CHIP_CLASS} border-slate-200/90 bg-white text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100`}
        >
          {assigneeShort}
        </span>
      )}
      <span
        className={STATUS_BADGE_CLASS}
        title={statusLabel}
        aria-label={`Status: ${statusLabel}`}
      >
        <Icon className={`h-4 w-4 ${visual.iconClass}`} aria-hidden strokeWidth={2} />
      </span>
    </div>
  );
}

export default TicketListRowMeta;

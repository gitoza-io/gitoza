import {
  Ban,
  CheckCircle2,
  FlaskConical,
  Inbox,
  OctagonAlert,
  Timer,
} from "lucide-react";
import { TICKET_STATUS_OPTIONS } from "./ticketStatus";
import { RELEASE_STATUS_QUICK_FILTERS } from "./ticketStatusQuickFilter";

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

/**
 * Options for MetadataEnumChip (status popover with icons).
 */
export function ticketStatusEnumOptions() {
  return TICKET_STATUS_OPTIONS.map((opt) => {
    const visual = STATUS_VISUAL[opt.value] ?? STATUS_VISUAL.open;
    return {
      value: opt.value,
      label: opt.label,
      icon: STATUS_ICONS[visual.icon] || Inbox,
      iconClass: visual.iconClass,
    };
  });
}

export { STATUS_ICONS, STATUS_VISUAL };

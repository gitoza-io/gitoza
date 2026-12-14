import { BookOpen, Bug, CheckSquare, Zap } from "lucide-react";

export const TICKET_TYPE_OPTIONS = Object.freeze([
  { value: "bug", label: "Bug" },
  { value: "story", label: "Story" },
  { value: "task", label: "Task" },
  { value: "spike", label: "Spike" },
]);

const TYPE_ICONS = {
  bug: Bug,
  story: BookOpen,
  task: CheckSquare,
  spike: Zap,
};

const TYPE_ICON_CLASS = {
  bug: "text-rose-600 dark:text-rose-400",
  story: "text-violet-600 dark:text-violet-400",
  task: "text-slate-600 dark:text-slate-300",
  spike: "text-amber-600 dark:text-amber-400",
};

/**
 * Options for MetadataEnumChip (type popover with icons, same pattern as status).
 */
export function ticketTypeEnumOptions() {
  return TICKET_TYPE_OPTIONS.map((opt) => ({
    value: opt.value,
    label: opt.label,
    icon: TYPE_ICONS[opt.value] || CheckSquare,
    iconClass: TYPE_ICON_CLASS[opt.value] || TYPE_ICON_CLASS.task,
  }));
}

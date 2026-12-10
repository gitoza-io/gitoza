/**
 * Ticket list sort modes for Releases / Tickets standup views.
 */

/** @typedef {'recent' | 'assignee'} TicketSortMode */

/** @type {{ value: TicketSortMode, label: string }[]} */
export const TICKET_SORT_OPTIONS = [
  { value: "recent", label: "Recently updated" },
  { value: "assignee", label: "Assignee" },
];

export const DEFAULT_TICKET_SORT_MODE = "recent";

/**
 * Map UI sort mode to list_tickets sort_by / sort_dir.
 * Assignee mode uses assigned_to ASC; backend compounds secondary status by
 * attention order (open → blocked → in_progress → in_testing → done → cancelled), not A–Z.
 * @param {string | null | undefined} mode
 * @returns {{ sort_by: string, sort_dir: string }}
 */
export function ticketSortParams(mode) {
  const key = String(mode ?? "").trim().toLowerCase();
  if (key === "assignee") {
    return { sort_by: "assigned_to", sort_dir: "asc" };
  }
  return { sort_by: "updated_at", sort_dir: "desc" };
}

/**
 * True when changing status should refetch to keep order (standup sorts).
 * @param {string | null | undefined} mode
 */
export function ticketSortRequiresResortOnStatusChange(mode) {
  return String(mode ?? "").trim().toLowerCase() === "assignee";
}

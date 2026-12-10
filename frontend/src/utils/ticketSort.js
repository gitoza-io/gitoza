/**
 * Ticket list sort modes for Releases / Tickets standup views.
 */

/** @typedef {'recent' | 'assignee' | 'status'} TicketSortMode */

/** @type {{ value: TicketSortMode, label: string }[]} */
export const TICKET_SORT_OPTIONS = [
  { value: "recent", label: "Recently updated" },
  { value: "assignee", label: "Assignee, then status" },
  { value: "status", label: "Status, then assignee" },
];

export const DEFAULT_TICKET_SORT_MODE = "recent";

/**
 * Map UI sort mode to list_tickets sort_by / sort_dir.
 * @param {string | null | undefined} mode
 * @returns {{ sort_by: string, sort_dir: string }}
 */
export function ticketSortParams(mode) {
  const key = String(mode ?? "").trim().toLowerCase();
  if (key === "assignee") {
    return { sort_by: "assigned_to", sort_dir: "asc" };
  }
  if (key === "status") {
    return { sort_by: "status", sort_dir: "asc" };
  }
  return { sort_by: "updated_at", sort_dir: "desc" };
}

/**
 * True when changing status should refetch to keep order (standup sorts).
 * @param {string | null | undefined} mode
 */
export function ticketSortRequiresResortOnStatusChange(mode) {
  const key = String(mode ?? "").trim().toLowerCase();
  return key === "assignee" || key === "status";
}

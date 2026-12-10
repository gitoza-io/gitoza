import { updateTicket } from "../services/api";

/**
 * Change only status using fields already on a ticket list row.
 * Omits body so the backend keeps the existing markdown body.
 *
 * @param {object} ticket - YamlTicketListItem-like row
 * @param {string} nextStatus
 * @param {string | null} [repoSlug]
 * @returns {Promise<object>}
 */
export async function updateTicketStatusFromListItem(ticket, nextStatus, repoSlug = null) {
  if (!ticket?.file_path) {
    throw new Error("Ticket file path is required.");
  }
  const status = String(nextStatus ?? "").trim().toLowerCase();
  if (!status) {
    throw new Error("Status is required.");
  }

  const tags = Array.isArray(ticket.tags) ? ticket.tags : [];
  const type = ticket.type ?? ticket.ticket_type ?? "task";

  return updateTicket(
    ticket.file_path,
    {
      title: ticket.title ?? "",
      tags,
      status,
      priority: ticket.priority ?? "medium",
      type,
      assigned_to: ticket.assigned_to ?? "",
      release: ticket.release ?? "",
      parent: ticket.parent ?? "",
    },
    repoSlug,
  );
}

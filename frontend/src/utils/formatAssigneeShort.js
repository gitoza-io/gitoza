const FIRST_WORD_MAX = 10;

/**
 * Compact display label for ticket-row assignee column.
 * Empty → "Unassigned". One token → as-is. Two+ → "First L." with long first truncated.
 *
 * @param {string | null | undefined} name
 * @returns {string}
 */
export function formatAssigneeShort(name) {
  const raw = String(name ?? "").trim();
  if (!raw) return "Unassigned";

  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];

  const firstRaw = parts[0];
  const last = parts[parts.length - 1];
  const lastInitial = last.charAt(0);
  if (!lastInitial) return firstRaw;

  const first =
    firstRaw.length > FIRST_WORD_MAX
      ? `${firstRaw.slice(0, FIRST_WORD_MAX - 1)}…`
      : firstRaw;

  return `${first} ${lastInitial.toUpperCase()}.`;
}

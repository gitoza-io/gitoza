/**
 * Convert between team-view flat filters and query-bar search chips.
 */

const VIEW_META_KEYS = new Set(["name", "entity", "project"]);

const TICKET_BUILTIN_CHIP_KEYS = new Set([
  "q",
  "tag",
  "status",
  "priority",
  "type",
  "assigned_to",
  "release",
]);

const CASE_BUILTIN_CHIP_KEYS = new Set([
  "q",
  "tag",
  "priority",
  "approve_status",
  "updated_by",
  "assigned_to",
  "automated",
]);

function builtinChipKeys(entity) {
  return entity === "cases" ? CASE_BUILTIN_CHIP_KEYS : TICKET_BUILTIN_CHIP_KEYS;
}

function asString(value) {
  if (value == null) return "";
  return String(value).trim();
}

/**
 * @param {Record<string, unknown> | null | undefined} filters
 * @param {"tickets" | "cases"} entity
 * @returns {Array<{ key: string, value: string }>}
 */
export function savedViewFiltersToChips(filters, entity = "tickets") {
  const chips = [];
  if (!filters || typeof filters !== "object") return chips;
  const builtins = builtinChipKeys(entity);

  const q = asString(filters.q);
  if (q) chips.push({ key: "q", value: q });

  for (const [rawKey, rawValue] of Object.entries(filters)) {
    const key = String(rawKey ?? "").trim();
    if (!key || VIEW_META_KEYS.has(key.toLowerCase()) || key.toLowerCase() === "q") {
      continue;
    }
    if (key.toLowerCase() === "tags") {
      const tags = Array.isArray(rawValue) ? rawValue : [rawValue];
      for (const tag of tags) {
        const value = asString(tag);
        if (value) chips.push({ key: "tag", value });
      }
      continue;
    }
    const value = asString(rawValue);
    if (!value) continue;
    if (builtins.has(key) || builtins.has(key.toLowerCase())) {
      chips.push({ key, value });
    } else {
      chips.push({ key, value });
    }
  }
  return chips;
}

/**
 * @param {Array<{ key?: string, value?: string }>} chips
 * @returns {Record<string, string | string[]>}
 */
export function chipsToSavedViewFilters(chips) {
  /** @type {Record<string, string | string[]>} */
  const filters = {};
  if (!Array.isArray(chips)) return filters;
  const tags = [];
  for (const chip of chips) {
    const key = String(chip?.key ?? "").trim();
    const value = asString(chip?.value);
    if (!key || !value) continue;
    if (key === "tag" || key === "tags") {
      if (!tags.some((t) => t.toLowerCase() === value.toLowerCase())) tags.push(value);
      continue;
    }
    if (key === "param" && chip?.paramKey) {
      filters[String(chip.paramKey).trim()] = value;
      continue;
    }
    filters[key] = value;
  }
  if (tags.length) filters.tags = tags;
  return filters;
}

export function savedViewHasFilters(filters) {
  return savedViewFiltersToChips(filters).length > 0;
}

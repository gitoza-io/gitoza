/**
 * Metadata visibility helpers for team-filter detail.
 */

import { ticketSearchKeys, caseSearchKeys } from "../constants/searchKeys.js";
import { withParamSearchKeys } from "./querySearch.js";

const VIEW_META_KEYS = new Set(["name", "entity", "project"]);

export const VIEW_FREE_TEXT_KEY = {
  key: "q",
  label: "Free text",
  type: "text",
};

function asString(value) {
  if (value == null) return "";
  return String(value).trim();
}

export function filterKeyForSearchKey(keyDef) {
  if (!keyDef) return "";
  if (keyDef.type === "tag" || keyDef.key === "tag" || keyDef.key === "tags") return "tags";
  return String(keyDef.key ?? "").trim();
}

export function searchKeysForViewEntity(entity, reviewEnabled = true, filterOptions = {}) {
  const base = entity === "cases" ? caseSearchKeys(reviewEnabled) : ticketSearchKeys();
  return [VIEW_FREE_TEXT_KEY, ...withParamSearchKeys(base, filterOptions)];
}

export function filterValueIsSet(filters, filterKey) {
  if (!filters || typeof filters !== "object" || !filterKey) return false;
  const raw = filters[filterKey];
  if (filterKey === "tags") {
    const tags = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
    return tags.some((t) => asString(t));
  }
  return Boolean(asString(raw));
}

/**
 * Filter keys currently set on a view, excluding metadata.
 * @param {Record<string, unknown> | null | undefined} filters
 * @returns {string[]}
 */
export function savedViewSetFilterKeys(filters) {
  if (!filters || typeof filters !== "object") return [];
  const keys = [];
  for (const [rawKey, rawValue] of Object.entries(filters)) {
    const key = String(rawKey ?? "").trim();
    if (!key || VIEW_META_KEYS.has(key.toLowerCase())) continue;
    if (key.toLowerCase() === "tags") {
      if (filterValueIsSet({ tags: rawValue }, "tags")) keys.push("tags");
      continue;
    }
    if (asString(rawValue)) keys.push(key);
  }
  return keys;
}

const TICKET_ONLY_KEYS = new Set(["type", "status", "release"]);
const CASE_ONLY_KEYS = new Set(["approve_status", "updated_by", "automated"]);

export function retainShownFilterKeys(keys, entity) {
  const drop = entity === "cases" ? TICKET_ONLY_KEYS : CASE_ONLY_KEYS;
  const next = [];
  const seen = new Set();
  for (const raw of keys || []) {
    const key = String(raw ?? "").trim();
    if (!key) continue;
    const shown = key.toLowerCase() === "tag" ? "tags" : key;
    if (drop.has(shown.toLowerCase()) || seen.has(shown)) continue;
    seen.add(shown);
    next.push(shown);
  }
  return next;
}

/**
 * Drop filter keys that do not belong after an entity switch.
 * Custom / shared keys are kept.
 */
export function retainFiltersForEntity(filters, entity) {
  const next = {};
  if (!filters || typeof filters !== "object") return next;
  const drop = entity === "cases" ? TICKET_ONLY_KEYS : CASE_ONLY_KEYS;
  for (const [rawKey, rawValue] of Object.entries(filters)) {
    const key = String(rawKey ?? "").trim();
    if (!key || VIEW_META_KEYS.has(key.toLowerCase())) continue;
    if (drop.has(key.toLowerCase())) continue;
    if (key.toLowerCase() === "tags") {
      const tags = (Array.isArray(rawValue) ? rawValue : [rawValue])
        .map((t) => asString(t))
        .filter(Boolean);
      if (tags.length) next.tags = tags;
      continue;
    }
    const value = asString(rawValue);
    if (value) next[key] = value;
  }
  return next;
}

/**
 * Unset built-in search keys, then known custom-field keys, for More fields.
 *
 * @param {{
 *   entity: "tickets" | "cases",
 *   project?: string | null,
 *   filters?: Record<string, unknown> | null,
 *   searchKeys?: Array<{ key: string, label?: string, type?: string }>,
 *   forceShow?: Iterable<string>,
 * }} opts
 * @returns {Array<{ id: string, label: string }>}
 */
export function savedViewMoreFieldItems({
  entity = "tickets",
  project = "",
  filters = {},
  searchKeys = [],
  forceShow = [],
} = {}) {
  const shown = new Set(
    [...(forceShow || [])].map((id) => String(id ?? "").trim().toLowerCase()).filter(Boolean),
  );
  const items = [];
  if (!asString(project) && !shown.has("project")) {
    items.push({ id: "project", label: "Project" });
  }

  const builtin = [];
  const custom = [];
  for (const keyDef of searchKeys) {
    const filterKey = filterKeyForSearchKey(keyDef);
    if (!filterKey || filterKey === "param") continue;
    const shownKey = filterKey.toLowerCase();
    if (shown.has(shownKey) || filterValueIsSet(filters, filterKey)) continue;
    const item = { id: filterKey, label: keyDef.label || filterKey };
    if (keyDef.type === "param-field") custom.push(item);
    else builtin.push(item);
  }
  return [...items, ...builtin, ...custom];
}

export function visibleSavedViewFilterKeys({
  entity = "tickets",
  filters = {},
  searchKeys = [],
  forceShow = [],
} = {}) {
  const forced = new Set(
    [...(forceShow || [])].map((id) => String(id ?? "").trim()).filter(Boolean),
  );
  const visible = [];
  const seen = new Set();
  for (const keyDef of searchKeys) {
    const filterKey = filterKeyForSearchKey(keyDef);
    if (!filterKey || seen.has(filterKey)) continue;
    if (filterValueIsSet(filters, filterKey) || forced.has(filterKey)) {
      visible.push(filterKey);
      seen.add(filterKey);
    }
  }
  for (const key of savedViewSetFilterKeys(filters)) {
    if (!seen.has(key)) {
      visible.push(key);
      seen.add(key);
    }
  }
  void entity;
  return visible;
}

export function normalizeSavedViewDraft(d) {
  const filters = {};
  const source = d?.filters && typeof d.filters === "object" ? d.filters : {};
  for (const [rawKey, rawValue] of Object.entries(source)) {
    const key = String(rawKey ?? "").trim();
    if (!key) continue;
    if (key.toLowerCase() === "tags") {
      const tags = (Array.isArray(rawValue) ? rawValue : [rawValue])
        .map((t) => asString(t))
        .filter(Boolean);
      if (tags.length) filters.tags = tags;
      continue;
    }
    const value = asString(rawValue);
    if (value) filters[key] = value;
  }
  return {
    name: asString(d?.name),
    entity: d?.entity === "cases" ? "cases" : "tickets",
    project: asString(d?.project),
    filters,
    body: String(d?.body ?? "").replace(/\s+$/u, ""),
  };
}

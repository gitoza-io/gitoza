/**
 * Key/value suggestion helpers for the team-filter Add filter composer.
 */

import { optionsForKey, suggestKeys } from "./querySearch.js";
import { filterKeyForSearchKey } from "./savedViewDetailModel.js";

function asString(value) {
  if (value == null) return "";
  return String(value).trim();
}

/**
 * Build search-style key defs from unset more-field items.
 * Tag uses search key `tag` so typing "tag" matches; commit maps it to `tags`.
 *
 * @param {Array<{ id: string, label: string }>} items
 * @param {Array<{ key: string, label?: string, type?: string }>} searchKeys
 */
export function savedViewAddFilterKeyDefs(items = [], searchKeys = []) {
  return (items || []).map((item) => {
    const id = String(item?.id ?? "").trim();
    if (id === "project") {
      return { key: "project", label: item.label || "Project", type: "enum" };
    }
    const keyDef = (searchKeys || []).find((k) => filterKeyForSearchKey(k) === id);
    if (!keyDef) {
      return { key: id, label: item.label || id, type: "param-field" };
    }
    return {
      ...keyDef,
      key: keyDef.key,
      label: item.label || keyDef.label || keyDef.key,
    };
  });
}

export function savedViewAddFilterKeySuggestions(draft, keyDefs = []) {
  return suggestKeys(draft, keyDefs);
}

export function savedViewAddFilterValueSuggestions({
  draft = "",
  keyDef = null,
  filterOptions = {},
  projectOptions = [],
} = {}) {
  if (!keyDef) return [];
  const prefix = asString(draft).toLowerCase();
  let options = [];
  if (keyDef.key === "project") {
    options = (projectOptions || []).map((opt) => ({
      value: String(opt.value ?? opt),
      label: String(opt.label || opt.value || opt),
    }));
  } else if (keyDef.key === "q" || keyDef.type === "text") {
    return [];
  } else {
    options = optionsForKey(keyDef, filterOptions);
  }
  return options
    .filter(
      (opt) =>
        !prefix ||
        String(opt.value).toLowerCase().startsWith(prefix) ||
        String(opt.label).toLowerCase().startsWith(prefix),
    )
    .map((opt) => ({
      value: opt.value,
      label: opt.label || opt.value,
    }));
}

export function savedViewAddFilterNeedsValueList(keyDef) {
  if (!keyDef) return false;
  if (keyDef.key === "q" || keyDef.type === "text") return false;
  return true;
}

/**
 * Map a composer commit onto project / filters.
 * Tag commits use filter key `tags`.
 */
export function savedViewAddFilterCommit(key, value, filters = {}) {
  const filterKey = key === "tag" || key === "tags" ? "tags" : String(key ?? "").trim();
  const nextValue = asString(value);
  if (!filterKey || !nextValue) {
    return { project: undefined, filters: { ...(filters || {}) } };
  }
  if (filterKey === "project") {
    return { project: nextValue, filters: { ...(filters || {}) } };
  }
  const next = { ...(filters || {}) };
  if (filterKey === "tags") {
    const current = Array.isArray(next.tags)
      ? next.tags.map((t) => asString(t)).filter(Boolean)
      : asString(next.tags)
        ? [asString(next.tags)]
        : [];
    if (!current.some((t) => t.toLowerCase() === nextValue.toLowerCase())) {
      current.push(nextValue);
    }
    next.tags = current;
    return { project: undefined, filters: next };
  }
  next[filterKey] = nextValue;
  return { project: undefined, filters: next };
}

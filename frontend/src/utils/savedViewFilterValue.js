/**
 * Value-picker helpers for team-filter chips.
 */

import { ASSIGNED_TO_ME, ASSIGNED_TO_ME_LABEL, canonicalAssignee } from "../constants/assignee.js";
import { TICKET_RELEASE_NONE, TICKET_RELEASE_NONE_LABEL } from "../constants/ticketRelease.js";
import { priorityColors } from "../components/TestCaseDetailModal.jsx";
import { optionsForKey } from "./querySearch.js";
import { ticketStatusEnumOptions } from "./ticketStatusVisual.js";
import { ticketTypeEnumOptions } from "./ticketTypeVisual.js";

function asString(value) {
  if (value == null) return "";
  return String(value).trim();
}

export function savedViewFilterValueIsMulti(keyDef) {
  return keyDef?.type === "tag" || keyDef?.key === "tag" || keyDef?.key === "tags";
}

export function savedViewFilterValueNeedsList(keyDef) {
  if (!keyDef) return false;
  if (keyDef.key === "q" || keyDef.type === "text") return false;
  return true;
}

export function savedViewFilterAllowsFreeValue(keyDef) {
  if (!keyDef) return false;
  if (keyDef.key === "project" || keyDef.type === "enum") return false;
  return true;
}

export function savedViewFilterValueOptions({
  keyDef = null,
  filterOptions = {},
  projectOptions = [],
} = {}) {
  if (!keyDef) return [];
  if (keyDef.key === "project") {
    return (projectOptions || []).map((opt) => ({
      value: String(opt.value ?? opt),
      label: String(opt.label || opt.value || opt),
    }));
  }
  if (keyDef.key === "q" || keyDef.type === "text") return [];
  return decorateSavedViewFilterOptions(keyDef, optionsForKey(keyDef, filterOptions));
}

function decorateSavedViewFilterOptions(keyDef, options) {
  if (keyDef?.key === "type") {
    const visual = new Map(ticketTypeEnumOptions().map((opt) => [opt.value, opt]));
    return options.map((opt) => {
      const match = visual.get(opt.value);
      return match ? { ...opt, icon: match.icon, iconClass: match.iconClass } : opt;
    });
  }
  if (keyDef?.key === "status") {
    const visual = new Map(ticketStatusEnumOptions().map((opt) => [opt.value, opt]));
    return options.map((opt) => {
      const match = visual.get(opt.value);
      return match ? { ...opt, icon: match.icon, iconClass: match.iconClass } : opt;
    });
  }
  if (keyDef?.key === "priority") {
    return options.map((opt) => ({
      ...opt,
      labelClass: priorityColors[String(opt.value).toLowerCase()] || "",
    }));
  }
  if (keyDef?.key === "approve_status") {
    return options.map((opt) => ({ ...opt, badge: "approve_status" }));
  }
  return options;
}

export function savedViewFilterValueVisual(keyDef, value) {
  const raw = asString(value);
  if (!raw) return null;
  const options = savedViewFilterValueOptions({ keyDef });
  return options.find((opt) => opt.value === raw || opt.label === raw) || null;
}

export function savedViewFilterValueSuggestions({
  draft = "",
  options = [],
  selectedValues = [],
} = {}) {
  const query = asString(draft).toLowerCase();
  const selected = new Set(
    (selectedValues || []).map((v) => asString(v).toLowerCase()).filter(Boolean),
  );
  return (options || [])
    .filter((opt) => {
      const value = asString(opt?.value);
      const label = asString(opt?.label || opt?.value);
      if (!value) return false;
      if (selected.has(value.toLowerCase()) || selected.has(label.toLowerCase())) return false;
      if (!query) return true;
      return value.toLowerCase().includes(query) || label.toLowerCase().includes(query);
    })
    .map((opt) => ({
      ...opt,
      value: opt.value,
      label: opt.label || opt.value,
    }));
}

export function savedViewFilterDisplayValue(keyDef, value) {
  const raw = asString(value);
  if (!raw) return "";
  if (raw === ASSIGNED_TO_ME) return ASSIGNED_TO_ME_LABEL;
  if (raw === TICKET_RELEASE_NONE) return TICKET_RELEASE_NONE_LABEL;
  const options = savedViewFilterValueOptions({ keyDef });
  const match = options.find((opt) => opt.value === raw || opt.label === raw);
  return match?.label || raw;
}

/**
 * Resolve a typed draft onto a committed filter value.
 * Returns null when a closed list rejects the draft.
 */
export function resolveSavedViewFilterDraft({
  draft = "",
  keyDef = null,
  options = [],
  filterOptions = {},
} = {}) {
  const raw = asString(draft);
  if (!raw) return "";
  const match = (options || []).find((opt) => {
    const value = asString(opt.value).toLowerCase();
    const label = asString(opt.label || opt.value).toLowerCase();
    return value === raw.toLowerCase() || label === raw.toLowerCase();
  });
  if (match) return match.value;
  if (!savedViewFilterAllowsFreeValue(keyDef)) return null;
  if (keyDef?.type === "user" || keyDef?.key === "assigned_to") {
    const names = filterOptions.assigned_to ?? filterOptions.updated_by ?? [];
    return canonicalAssignee(raw, names);
  }
  return raw;
}

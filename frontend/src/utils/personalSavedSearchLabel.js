/**
 * Display label for an unnamed personal saved search.
 * Uses the same key/value labels as TreeQuerySearchBar chips.
 */

function chipKeyLabel(chip, searchKeys) {
  if (chip?.key === "q") return "Search";
  return searchKeys.find((k) => k.key === chip?.key)?.label ?? chip?.key ?? "";
}

function chipValueLabel(chip, searchKeys) {
  const kd = searchKeys.find((k) => k.key === chip?.key);
  const special = kd?.specialOptions?.find((opt) => opt.value === chip?.value);
  if (special) return special.label || special.value;
  const opt = kd?.options?.find((o) => o.value === chip?.value);
  if (opt) return opt.label || opt.value;
  return String(chip?.value ?? "");
}

/**
 * @param {Array<{ key?: string, value?: string }>} chips
 * @param {Array<{ key: string, label?: string, options?: Array<{ value: string, label?: string }>, specialOptions?: Array<{ value: string, label?: string }> }>} [searchKeys]
 * @returns {Array<{ keyLabel: string, valueLabel: string }>}
 */
export function personalSavedSearchLabelParts(chips, searchKeys = []) {
  const keys = Array.isArray(searchKeys) ? searchKeys : [];
  return (Array.isArray(chips) ? chips : [])
    .filter((chip) => chip?.key && String(chip.value ?? "").trim())
    .map((chip) => ({
      keyLabel: chipKeyLabel(chip, keys),
      valueLabel: chipValueLabel(chip, keys),
    }));
}

/**
 * @param {Array<{ key?: string, value?: string }>} chips
 * @param {Array<{ key: string, label?: string, options?: Array<{ value: string, label?: string }>, specialOptions?: Array<{ value: string, label?: string }> }>} [searchKeys]
 * @returns {string}
 */
export function formatPersonalSavedSearchLabel(chips, searchKeys = []) {
  return personalSavedSearchLabelParts(chips, searchKeys)
    .map((part) => `${part.keyLabel}: ${part.valueLabel}`)
    .join(" · ");
}

/**
 * Order-independent identity for a chip set.
 * @param {Array<{ key?: string, value?: string }>} chips
 * @returns {string}
 */
export function personalSavedSearchSignature(chips) {
  return (Array.isArray(chips) ? chips : [])
    .filter((chip) => chip?.key && String(chip.value ?? "").trim())
    .map((chip) => `${String(chip.key).trim()}\0${String(chip.value).trim()}`)
    .sort()
    .join("\n");
}

/**
 * Collapse when chips become a new non-empty set. Clearing chips does not expand.
 * @param {string | null} prevSignature
 * @param {string} nextSignature
 * @returns {boolean}
 */
export function shouldAutoCollapseSavedSearches(prevSignature, nextSignature) {
  if (!nextSignature) return false;
  if (prevSignature == null) return true;
  return nextSignature !== prevSignature;
}

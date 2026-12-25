import { describe, expect, it } from "vitest";
import { searchKeysForViewEntity, savedViewMoreFieldItems } from "./savedViewDetailModel.js";
import {
  savedViewAddFilterCommit,
  savedViewAddFilterKeyDefs,
  savedViewAddFilterKeySuggestions,
  savedViewAddFilterValueSuggestions,
} from "./savedViewAddFilter.js";

describe("savedViewAddFilter", () => {
  const searchKeys = searchKeysForViewEntity("tickets", true, { param_keys: ["sprint"] });
  const items = savedViewMoreFieldItems({
    entity: "tickets",
    project: "",
    filters: { status: "open" },
    searchKeys,
  });
  const keyDefs = savedViewAddFilterKeyDefs(items, searchKeys);

  it("matches Priority when typing pri", () => {
    const suggestions = savedViewAddFilterKeySuggestions("pri", keyDefs);
    expect(suggestions.map((item) => item.label)).toEqual(["Priority"]);
    expect(suggestions[0].key).toBe("priority");
  });

  it("filters priority values by prefix after the key is selected", () => {
    const priority = keyDefs.find((k) => k.key === "priority");
    const suggestions = savedViewAddFilterValueSuggestions({
      draft: "h",
      keyDef: priority,
    });
    expect(suggestions.map((item) => item.value)).toEqual(["high"]);
  });

  it("commits Tag onto the tags filter key", () => {
    const committed = savedViewAddFilterCommit("tag", "smoke", { status: "open" });
    expect(committed.filters).toEqual({ status: "open", tags: ["smoke"] });
  });
});

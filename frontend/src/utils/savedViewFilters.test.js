import { describe, expect, it } from "vitest";
import { chipsToSavedViewFilters, savedViewFiltersToChips } from "./savedViewFilters.js";

describe("savedViewFilters", () => {
  it("converts flat ticket filters including custom fields and tags", () => {
    const chips = savedViewFiltersToChips(
      {
        status: "open",
        sprint: "33",
        assigned_to: "__me__",
        tags: ["smoke"],
        q: "login",
      },
      "tickets",
    );
    expect(chips).toEqual([
      { key: "q", value: "login" },
      { key: "status", value: "open" },
      { key: "sprint", value: "33" },
      { key: "assigned_to", value: "__me__" },
      { key: "tag", value: "smoke" },
    ]);
  });

  it("round-trips chips to flat filters", () => {
    const filters = chipsToSavedViewFilters([
      { key: "status", value: "open" },
      { key: "tag", value: "smoke" },
      { key: "tag", value: "reg" },
      { key: "sprint", value: "33" },
    ]);
    expect(filters).toEqual({
      status: "open",
      sprint: "33",
      tags: ["smoke", "reg"],
    });
  });
});

import { describe, expect, it } from "vitest";
import {
  savedViewMoreFieldItems,
  searchKeysForViewEntity,
  visibleSavedViewFilterKeys,
} from "./savedViewDetailModel.js";

describe("savedViewDetailModel", () => {
  it("shows only set filter keys in the metadata strip", () => {
    const searchKeys = searchKeysForViewEntity("tickets", true, { param_keys: ["sprint"] });
    const visible = visibleSavedViewFilterKeys({
      entity: "tickets",
      filters: { status: "open", sprint: "33" },
      searchKeys,
    });
    expect(visible).toEqual(["status", "sprint"]);
    expect(visible).not.toContain("priority");
    expect(visible).not.toContain("q");
  });

  it("lists unset built-in and custom keys in more fields", () => {
    const searchKeys = searchKeysForViewEntity("tickets", true, { param_keys: ["sprint"] });
    const items = savedViewMoreFieldItems({
      entity: "tickets",
      project: "",
      filters: { status: "open" },
      searchKeys,
    });
    const ids = items.map((item) => item.id);
    expect(ids[0]).toBe("project");
    expect(ids).toContain("priority");
    expect(ids).toContain("q");
    expect(ids).toContain("tags");
    expect(ids).toContain("sprint");
    expect(ids).not.toContain("status");
  });
});

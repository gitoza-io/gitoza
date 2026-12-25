import { describe, expect, it } from "vitest";
import {
  retainShownFilterKeys,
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

  it("keeps empty shown keys on the strip and out of add filter", () => {
    const searchKeys = searchKeysForViewEntity("tickets", true, { param_keys: ["sprint"] });
    const visible = visibleSavedViewFilterKeys({
      entity: "tickets",
      filters: {},
      searchKeys,
      forceShow: ["assigned_to", "sprint"],
    });
    expect(visible).toEqual(["assigned_to", "sprint"]);
    const items = savedViewMoreFieldItems({
      entity: "tickets",
      project: "",
      filters: {},
      searchKeys,
      forceShow: ["assigned_to", "sprint", "project"],
    });
    const ids = items.map((item) => item.id);
    expect(ids).not.toContain("assigned_to");
    expect(ids).not.toContain("sprint");
    expect(ids).not.toContain("project");
  });

  it("drops ticket-only shown keys after switching to tests", () => {
    expect(retainShownFilterKeys(["status", "assigned_to", "tags"], "cases")).toEqual([
      "assigned_to",
      "tags",
    ]);
  });
});

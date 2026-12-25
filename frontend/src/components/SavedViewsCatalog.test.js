import { describe, expect, it } from "vitest";
import { groupSavedViews } from "./SavedViewsCatalog.jsx";

describe("groupSavedViews", () => {
  it("splits ticket and case views and hides disabled modules", () => {
    const views = [
      { name: "Sprint", entity: "tickets", file_path: "a" },
      { name: "Smoke", entity: "cases", file_path: "b" },
    ];
    expect(groupSavedViews(views, { ticketsEnabled: true, casesEnabled: true })).toEqual({
      tickets: [views[0]],
      cases: [views[1]],
    });
    expect(groupSavedViews(views, { ticketsEnabled: false, casesEnabled: true })).toEqual({
      tickets: [],
      cases: [views[1]],
    });
  });
});

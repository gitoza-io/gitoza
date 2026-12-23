import { describe, expect, it } from "vitest";
import { ASSIGNED_TO_ME } from "../constants/assignee.js";
import { searchKeysForViewEntity } from "./savedViewDetailModel.js";
import {
  resolveSavedViewFilterDraft,
  savedViewFilterAllowsFreeValue,
  savedViewFilterDisplayValue,
  savedViewFilterValueNeedsList,
  savedViewFilterValueSuggestions,
  savedViewFilterValueOptions,
  savedViewFilterValueVisual,
} from "./savedViewFilterValue.js";

describe("savedViewFilterValue", () => {
  const searchKeys = searchKeysForViewEntity("tickets", true, { param_keys: ["sprint"] });
  const status = searchKeys.find((k) => k.key === "status");
  const type = searchKeys.find((k) => k.key === "type");
  const priority = searchKeys.find((k) => k.key === "priority");
  const assigned = searchKeys.find((k) => k.key === "assigned_to");
  const sprint = searchKeys.find((k) => k.key === "sprint");
  const freeText = searchKeys.find((k) => k.key === "q");

  it("uses a value list for enums, users, and custom fields", () => {
    expect(savedViewFilterValueNeedsList(status)).toBe(true);
    expect(savedViewFilterValueNeedsList(assigned)).toBe(true);
    expect(savedViewFilterValueNeedsList(sprint)).toBe(true);
    expect(savedViewFilterValueNeedsList(freeText)).toBe(false);
    expect(savedViewFilterAllowsFreeValue(status)).toBe(false);
    expect(savedViewFilterAllowsFreeValue(assigned)).toBe(true);
  });

  it("filters status options by search text", () => {
    const options = savedViewFilterValueOptions({ keyDef: status });
    const suggestions = savedViewFilterValueSuggestions({ draft: "prog", options });
    expect(suggestions.map((item) => item.value)).toEqual(["in_progress"]);
  });

  it("rejects unknown status drafts and displays assigned-to-me", () => {
    const options = savedViewFilterValueOptions({ keyDef: status });
    expect(resolveSavedViewFilterDraft({ draft: "nope", keyDef: status, options })).toBeNull();
    expect(resolveSavedViewFilterDraft({ draft: "Open", keyDef: status, options })).toBe("open");
    expect(savedViewFilterDisplayValue(assigned, ASSIGNED_TO_ME)).toBe("Assigned to me");
  });

  it("adds ticket type and status icons and priority color", () => {
    const typeVisual = savedViewFilterValueVisual(type, "bug");
    const statusVisual = savedViewFilterValueVisual(status, "open");
    const priorityVisual = savedViewFilterValueVisual(priority, "high");
    expect(typeVisual?.icon).toBeTruthy();
    expect(statusVisual?.icon).toBeTruthy();
    expect(priorityVisual?.labelClass).toContain("text-red-600");
  });
});

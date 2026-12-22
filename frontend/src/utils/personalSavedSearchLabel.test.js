import { describe, expect, it } from "vitest";
import { ticketSearchKeys } from "../constants/searchKeys.js";
import { withParamSearchKeys } from "./querySearch.js";
import {
  formatPersonalSavedSearchLabel,
  personalSavedSearchLabelParts,
  personalSavedSearchSignature,
  shouldAutoCollapseSavedSearches,
} from "./personalSavedSearchLabel.js";

describe("formatPersonalSavedSearchLabel", () => {
  const searchKeys = withParamSearchKeys(ticketSearchKeys(), {
    param_keys: ["sprint"],
  });

  it("joins chip labels with the search placeholder separator", () => {
    expect(
      formatPersonalSavedSearchLabel(
        [
          { key: "status", value: "open" },
          { key: "sprint", value: "33" },
          { key: "tag", value: "smoke" },
        ],
        searchKeys,
      ),
    ).toBe("Status: Open · sprint: 33 · Tag: smoke");
  });

  it("labels free text, assigned-to-me, and tags", () => {
    expect(
      formatPersonalSavedSearchLabel(
        [
          { key: "q", value: "login" },
          { key: "assigned_to", value: "__me__" },
          { key: "tag", value: "smoke" },
        ],
        searchKeys,
      ),
    ).toBe("Search: login · Assigned to: Assigned to me · Tag: smoke");
  });
});

describe("personalSavedSearchLabelParts", () => {
  const searchKeys = withParamSearchKeys(ticketSearchKeys(), {
    param_keys: ["sprint"],
  });

  it("returns key and value labels for built-in, custom, tag, text, and me chips", () => {
    expect(
      personalSavedSearchLabelParts(
        [
          { key: "status", value: "open" },
          { key: "sprint", value: "33" },
          { key: "tag", value: "smoke" },
          { key: "q", value: "login" },
          { key: "assigned_to", value: "__me__" },
        ],
        searchKeys,
      ),
    ).toEqual([
      { keyLabel: "Status", valueLabel: "Open" },
      { keyLabel: "sprint", valueLabel: "33" },
      { keyLabel: "Tag", valueLabel: "smoke" },
      { keyLabel: "Search", valueLabel: "login" },
      { keyLabel: "Assigned to", valueLabel: "Assigned to me" },
    ]);
  });
});

describe("personalSavedSearchSignature", () => {
  it("treats chip order as the same set", () => {
    expect(
      personalSavedSearchSignature([
        { key: "tag", value: "smoke" },
        { key: "status", value: "open" },
      ]),
    ).toBe(
      personalSavedSearchSignature([
        { key: "status", value: "open" },
        { key: "tag", value: "smoke" },
      ]),
    );
  });
});

describe("shouldAutoCollapseSavedSearches", () => {
  it("collapses when chips become a new non-empty set", () => {
    expect(shouldAutoCollapseSavedSearches(null, "status\0open")).toBe(true);
    expect(shouldAutoCollapseSavedSearches("", "status\0open")).toBe(true);
    expect(shouldAutoCollapseSavedSearches("status\0open", "priority\0high")).toBe(true);
  });

  it("does not collapse on empty chips or an unchanged set", () => {
    expect(shouldAutoCollapseSavedSearches(null, "")).toBe(false);
    expect(shouldAutoCollapseSavedSearches("status\0open", "")).toBe(false);
    expect(shouldAutoCollapseSavedSearches("status\0open", "status\0open")).toBe(false);
  });
});

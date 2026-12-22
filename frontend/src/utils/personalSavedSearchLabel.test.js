import { describe, expect, it } from "vitest";
import { ticketSearchKeys } from "../constants/searchKeys.js";
import { withParamSearchKeys } from "./querySearch.js";
import {
  formatPersonalSavedSearchLabel,
  personalSavedSearchSignature,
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

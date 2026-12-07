import { describe, expect, it } from "vitest";
import { isPathUnderResultsRoot } from "./openLocalHtmlFile.js";

describe("isPathUnderResultsRoot", () => {
  it("allows the root itself and children", () => {
    expect(
      isPathUnderResultsRoot(
        "/Users/me/results/playwright/index.html",
        "/Users/me/results",
      ),
    ).toBe(true);
    expect(isPathUnderResultsRoot("/Users/me/results", "/Users/me/results")).toBe(
      true,
    );
  });

  it("rejects paths outside the root", () => {
    expect(
      isPathUnderResultsRoot("/Users/me/other/index.html", "/Users/me/results"),
    ).toBe(false);
  });

  it("rejects .. traversal", () => {
    expect(
      isPathUnderResultsRoot(
        "/Users/me/results/../secret/index.html",
        "/Users/me/results",
      ),
    ).toBe(false);
  });

  it("normalizes windows separators", () => {
    expect(
      isPathUnderResultsRoot(
        "C:\\data\\results\\log.html",
        "C:/data/results",
      ),
    ).toBe(true);
  });
});

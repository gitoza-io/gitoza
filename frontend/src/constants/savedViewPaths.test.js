import { describe, expect, it } from "vitest";
import { isSavedViewPath, savedViewIdFromPath } from "./savedViewPaths.js";

describe("savedViewPaths", () => {
  it("accepts a single markdown file under .gitoza/filters", () => {
    expect(isSavedViewPath(".gitoza/filters/V-ABC123.md")).toBe(true);
    expect(savedViewIdFromPath(".gitoza/filters/V-ABC123.md")).toBe("V-ABC123");
  });

  it("rejects nested or escaped paths", () => {
    expect(isSavedViewPath(".gitoza/filters/nested/V-ABC123.md")).toBe(false);
    expect(isSavedViewPath(".gitoza/views/V-ABC123.md")).toBe(false);
    expect(isSavedViewPath(".gitoza/tasks/tickets/demo/T-1.md")).toBe(false);
  });
});

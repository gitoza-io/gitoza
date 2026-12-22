import { describe, expect, it } from "vitest";
import { isSavedViewPath, savedViewIdFromPath } from "./savedViewPaths.js";

describe("savedViewPaths", () => {
  it("accepts a single markdown file under .gitoza/views", () => {
    expect(isSavedViewPath(".gitoza/views/V-ABC123.md")).toBe(true);
    expect(savedViewIdFromPath(".gitoza/views/V-ABC123.md")).toBe("V-ABC123");
  });

  it("rejects nested or escaped paths", () => {
    expect(isSavedViewPath(".gitoza/views/nested/V-ABC123.md")).toBe(false);
    expect(isSavedViewPath(".gitoza/tasks/tickets/demo/T-1.md")).toBe(false);
  });
});

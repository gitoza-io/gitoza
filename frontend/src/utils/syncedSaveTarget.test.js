import { describe, expect, it } from "vitest";
import { syncedSaveTarget } from "./syncedSaveTarget.js";

const PATH_A = ".gitoza/wiki/a.md";
const PATH_B = ".gitoza/wiki/b.md";

describe("syncedSaveTarget", () => {
  it("returns the synced path when ready and all paths match", () => {
    expect(
      syncedSaveTarget({
        ready: true,
        syncedPath: PATH_A,
        detailPath: PATH_A,
        selectedPath: PATH_A,
      }),
    ).toBe(PATH_A);
  });

  it("returns null when the form is not ready", () => {
    expect(
      syncedSaveTarget({
        ready: false,
        syncedPath: PATH_A,
        detailPath: PATH_A,
        selectedPath: PATH_A,
      }),
    ).toBeNull();
  });

  it("returns null when selection has moved to another document", () => {
    expect(
      syncedSaveTarget({
        ready: true,
        syncedPath: PATH_A,
        detailPath: PATH_A,
        selectedPath: PATH_B,
      }),
    ).toBeNull();
  });

  it("returns null when detail already belongs to another document", () => {
    expect(
      syncedSaveTarget({
        ready: true,
        syncedPath: PATH_A,
        detailPath: PATH_B,
        selectedPath: PATH_B,
      }),
    ).toBeNull();
  });

  it("returns null when any path is missing", () => {
    expect(
      syncedSaveTarget({
        ready: true,
        syncedPath: PATH_A,
        detailPath: PATH_A,
        selectedPath: null,
      }),
    ).toBeNull();
  });
});

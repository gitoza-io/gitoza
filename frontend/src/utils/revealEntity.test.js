/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  caseProjectOpenFocus,
  entityHiddenByActiveFilter,
  entityRowSelector,
  expandKeysForFolder,
  findCaseInBuiltTree,
  folderRowSelector,
  loadUntilFilePath,
  mergeExpandKeys,
  pathIsUnderOrEqual,
  releaseFocusForLinkedTicket,
  rowIsSelectedInList,
  selectedPathsForOpenEntity,
  runFocusForReveal,
  scrollEntityRowIntoView,
  ticketOpenFocusForReveal,
  wikiOpenFocusForPage,
} from "./revealEntity.js";
import { TICKETS_ROOT } from "../constants/ticketPaths.js";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("revealEntity", () => {
  it("builds selectors and detects folder containment", () => {
    expect(entityRowSelector(".gitoza/tasks/tickets/app/GITO-1.md")).toContain(
      "data-case-file-path",
    );
    expect(folderRowSelector(".gitoza/test/cases/auth")).toContain("data-folder-path");
    expect(pathIsUnderOrEqual(".gitoza/wiki/guides/setup.md", ".gitoza/wiki/guides")).toBe(true);
    expect(pathIsUnderOrEqual(".gitoza/wiki/other/setup.md", ".gitoza/wiki/guides")).toBe(false);
  });

  it("merges expand keys without cloning when nothing changes", () => {
    const prev = new Set(["auth"]);
    expect(mergeExpandKeys(prev, ["auth"])).toBe(prev);
    expect([...mergeExpandKeys(prev, ["auth", "auth/login"])]).toEqual(["auth", "auth/login"]);
  });

  it("finds a case row in a built tree", () => {
    const tree = [
      {
        name: "auth",
        cases: [{ file_path: "cases/auth/login.md" }],
        children: [
          {
            name: "debug",
            cases: [{ file_path: "cases/auth/debug/smoke.md" }],
            children: [],
          },
        ],
      },
    ];
    expect(findCaseInBuiltTree(tree, "cases/auth/debug/smoke.md")).toEqual({
      listId: "auth/debug",
      index: 0,
      count: 1,
    });
  });

  it("scrolls a matching entity row into view", () => {
    const row = document.createElement("div");
    row.setAttribute("data-case-file-path", "cases/auth/login.md");
    row.scrollIntoView = vi.fn();
    document.body.appendChild(row);
    expect(scrollEntityRowIntoView("cases/auth/login.md")).toBe(true);
    expect(row.scrollIntoView).toHaveBeenCalled();
  });

  it("loads more until the target path appears", async () => {
    let items = [{ file_path: "a.md" }];
    const fetchMore = vi.fn(async () => {
      items = [...items, { file_path: "b.md" }];
      return items;
    });
    const found = await loadUntilFilePath("b.md", {
      getItems: () => items,
      hasMore: () => items.length < 2,
      fetchMore,
    });
    expect(found).toBe(true);
    expect(fetchMore).toHaveBeenCalledTimes(1);
  });

  it("collects ancestor expand keys for a nested folder", () => {
    const tree = [
      {
        name: "auth.gitoza.test",
        directory_path: ".gitoza/test/cases/auth",
        children: [
          {
            name: "login",
            directory_path: ".gitoza/test/cases/auth/login",
            children: [],
          },
        ],
      },
    ];
    expect([...expandKeysForFolder(tree, ".gitoza/test/cases/auth/login")]).toEqual([
      "auth.gitoza.test",
    ]);
  });

  it("treats a selected row as hidden only when a filter is active", () => {
    const rows = [{ file_path: "a.md" }];
    expect(entityHiddenByActiveFilter("b.md", true, rows)).toBe(true);
    expect(entityHiddenByActiveFilter("a.md", true, rows)).toBe(false);
    expect(entityHiddenByActiveFilter("b.md", false, rows)).toBe(false);
  });

  it("highlights the open row even when the multi-select set is stale", () => {
    const stale = new Set(["old.md"]);
    expect(
      rowIsSelectedInList("new.md", {
        openPath: "new.md",
        selectedPaths: stale,
        multiSelectActive: true,
      }),
    ).toBe(true);
    expect(
      rowIsSelectedInList("old.md", {
        openPath: "new.md",
        selectedPaths: stale,
        multiSelectActive: true,
      }),
    ).toBe(true);
    expect([...selectedPathsForOpenEntity(stale, "new.md")]).toEqual(["new.md"]);
    expect(selectedPathsForOpenEntity(stale, "old.md")).toBe(stale);
  });
});

describe("per-module deep-link selection", () => {
  it("switches ticket project focus only when another project is open", () => {
    const ticketB = `${TICKETS_ROOT}/bravo/B-1.md`;
    expect(ticketOpenFocusForReveal(ticketB, `${TICKETS_ROOT}/alpha`)).toBe(
      `${TICKETS_ROOT}/bravo`,
    );
    expect(ticketOpenFocusForReveal(ticketB, null)).toBeNull();
    expect(ticketOpenFocusForReveal(ticketB, `${TICKETS_ROOT}/bravo`)).toBeNull();
  });

  it("opens the case project when a different project is focused", () => {
    const filePath = ".gitoza/test/cases/beta/auth/login.md";
    expect(caseProjectOpenFocus(filePath, ".gitoza/test/cases/alpha")).toBe(
      ".gitoza/test/cases/beta",
    );
    expect(caseProjectOpenFocus(filePath, null)).toBeNull();
    expect(caseProjectOpenFocus(filePath, ".gitoza/test/cases/beta")).toBeNull();
  });

  it("switches wiki folder focus when the page is outside the open folder", () => {
    expect(
      wikiOpenFocusForPage(".gitoza/wiki/other/setup.md", ".gitoza/wiki/guides"),
    ).toBe(".gitoza/wiki/other");
    expect(
      wikiOpenFocusForPage(".gitoza/wiki/guides/setup.md", ".gitoza/wiki/guides"),
    ).toBeNull();
    expect(wikiOpenFocusForPage(".gitoza/wiki/guides/setup.md", null)).toBeNull();
  });

  it("switches release focus when a linked ticket is outside the open release", () => {
    expect(
      releaseFocusForLinkedTicket({
        openedProjectName: "app",
        openedReleaseId: "app/old",
        ticketReleaseId: "app/next",
      }),
    ).toEqual({ projectName: "app", releaseId: "app/next" });
    expect(
      releaseFocusForLinkedTicket({
        openedProjectName: null,
        openedReleaseId: null,
        ticketReleaseId: "app/next",
      }),
    ).toBeNull();
    expect(
      releaseFocusForLinkedTicket({
        openedProjectName: "app",
        openedReleaseId: null,
        ticketReleaseId: "app/next",
      }),
    ).toBeNull();
  });

  it("opens a run only when another run is already focused", () => {
    expect(runFocusForReveal(null, "run-2")).toBe("catalog");
    expect(runFocusForReveal("run-1", "run-2")).toBe("switch");
    expect(runFocusForReveal("run-2", "run-2")).toBe("already");
  });
});

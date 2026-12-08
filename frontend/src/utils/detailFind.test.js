/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  FIND_MARK_ATTR,
  applyFindMarks,
  clearFindMarks,
  selectionTextInsideRoot,
} from "./detailFind.js";

describe("detailFind", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("applies case-insensitive marks and clears them", () => {
    const root = document.createElement("div");
    root.textContent = "Hello Failure HELLO";
    document.body.appendChild(root);

    const marks = applyFindMarks(root, "hello");
    expect(marks).toHaveLength(2);
    expect(root.querySelectorAll(`mark[${FIND_MARK_ATTR}]`)).toHaveLength(2);
    expect(root.textContent).toBe("Hello Failure HELLO");

    clearFindMarks(root);
    expect(root.querySelectorAll(`mark[${FIND_MARK_ATTR}]`)).toHaveLength(0);
    expect(root.textContent).toBe("Hello Failure HELLO");
  });

  it("returns empty for blank query", () => {
    const root = document.createElement("div");
    root.textContent = "abc";
    expect(applyFindMarks(root, "  ")).toEqual([]);
    expect(root.querySelectorAll("mark")).toHaveLength(0);
  });

  it("finds multiple matches in one text node", () => {
    const root = document.createElement("div");
    root.textContent = "foo bar foo";
    const marks = applyFindMarks(root, "foo");
    expect(marks).toHaveLength(2);
    expect(marks.map((m) => m.textContent)).toEqual(["foo", "foo"]);
  });

  it("skips the find bar region", () => {
    const root = document.createElement("div");
    const bar = document.createElement("div");
    bar.setAttribute("data-gitoza-find-bar", "1");
    bar.textContent = "needle";
    const body = document.createElement("div");
    body.textContent = "needle in body";
    root.append(bar, body);
    const marks = applyFindMarks(root, "needle");
    expect(marks).toHaveLength(1);
    expect(body.querySelector("mark")?.textContent).toBe("needle");
  });

  it("reads selection only when inside root", () => {
    const root = document.createElement("div");
    root.textContent = "inside";
    const outside = document.createElement("div");
    outside.textContent = "outside";
    document.body.append(root, outside);

    const range = document.createRange();
    range.selectNodeContents(root.firstChild);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    expect(selectionTextInsideRoot(sel, root)).toBe("inside");

    range.selectNodeContents(outside.firstChild);
    sel.removeAllRanges();
    sel.addRange(range);
    expect(selectionTextInsideRoot(sel, root)).toBe("");
  });
});

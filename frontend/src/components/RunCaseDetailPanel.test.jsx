/**
 * @vitest-environment jsdom
 */
import { act, createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RunCaseDetailPanel from "./RunCaseDetailPanel.jsx";

vi.mock("../services/api", () => ({
  getGitUserName: vi.fn(async () => ({ user_name: "tester" })),
}));

vi.mock("./CaseDetailView", () => ({
  default: ({ runAssignee }) =>
    createElement(
      "div",
      null,
      createElement("span", { "data-testid": "assignee" }, runAssignee?.value ?? ""),
    ),
}));

vi.mock("./CommentStream", () => ({
  default: () => null,
}));

let container = null;
let root = null;

const caseA = {
  file_path: "cases/a.md",
  case_id: "TC-A",
  assigned_to: "Ada",
  comments: [],
};

function renderPanel(props = {}, { strict = false } = {}) {
  const tree = createElement(RunCaseDetailPanel, {
    selectedCaseId: caseA.file_path,
    runCases: [caseA],
    runId: "R-AAAAAA",
    runAssignedTo: "Run Owner",
    runCaseContent: { title: "Case A", case_id: "TC-A" },
    onPatchRunCase: vi.fn(),
    ...props,
  });
  act(() => {
    root.render(strict ? createElement(StrictMode, null, tree) : tree);
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  container = null;
  root = null;
});

describe("RunCaseDetailPanel autosave gates", () => {
  it("does not clear the case assignee on Strict Mode remount", async () => {
    const onPatchRunCase = vi.fn(async () => {});
    renderPanel({ onPatchRunCase }, { strict: true });
    await act(async () => {});
    expect(container.querySelector('[data-testid="assignee"]')?.textContent).toBe("Ada");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    expect(onPatchRunCase).not.toHaveBeenCalled();
  });
});

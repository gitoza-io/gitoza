/**
 * @vitest-environment jsdom
 */
import { act, createElement, forwardRef, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RunSummaryPanel from "./RunSummaryPanel.jsx";

vi.mock("../services/api", () => ({
  getGitUserName: vi.fn(async () => ({ user_name: "tester" })),
  getRunBreakdown: vi.fn(async () => ({})),
  fetchAllRunCases: vi.fn(async () => []),
  getCaseDetail: vi.fn(async () => null),
}));

vi.mock("./BodyMarkdownEditor", () => ({
  default: forwardRef(({ value, onChange, ...props }, ref) =>
    createElement("textarea", {
      ref,
      value: value ?? "",
      "aria-label": props["aria-label"] || "Run description (Markdown)",
      onChange: (e) => onChange?.(e.target.value),
    }),
  ),
}));

vi.mock("./RunBreakdownStats", () => ({
  default: () => null,
}));

vi.mock("./CommentStream", () => ({
  default: () => null,
}));

let container = null;
let root = null;

const runA = {
  run_id: "R-AAAAAA",
  name: "Run A",
  description: "Alpha notes",
  assigned_to: "Ada",
  requirement_ids: ["DEMO-1"],
  release: "demo/1.0",
  approve_status: "draft",
};

const runB = {
  run_id: "R-BBBBBB",
  name: "Run B",
  description: "Beta notes",
  assigned_to: "Bea",
  requirement_ids: ["DEMO-2"],
  release: "demo/2.0",
  approve_status: "draft",
};

function renderPanel(props = {}, { strict = false } = {}) {
  const tree = createElement(RunSummaryPanel, {
    run: runA,
    onSaveRun: vi.fn(),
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

describe("RunSummaryPanel autosave gates", () => {
  it("does not save empty frontmatter on Strict Mode remount", async () => {
    const onSaveRun = vi.fn(async () => {});
    renderPanel({ onSaveRun }, { strict: true });
    await act(async () => {});
    expect(container.textContent).toContain("Ada");
    expect(container.textContent).toContain("DEMO-1");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    expect(onSaveRun).not.toHaveBeenCalled();
  });

  it("does not patch the next run with the previous run draft", async () => {
    const onSaveRun = vi.fn(async () => {});
    renderPanel({ run: runA, onSaveRun });
    await act(async () => {});

    const editor = container.querySelector('[aria-label="Run description (Markdown)"]');
    expect(editor).toBeTruthy();
    await act(async () => {
      editor.value = "Edited A";
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    });

    renderPanel({ run: runB, onSaveRun });
    await act(async () => {});

    expect(
      onSaveRun.mock.calls.some(
        (call) => call[0]?.run_id === "R-BBBBBB" && call[0]?.description === "Edited A",
      ),
    ).toBe(false);
    expect(container.textContent).toContain("Bea");
  });
});

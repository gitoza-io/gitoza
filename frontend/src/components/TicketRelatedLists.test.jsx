/**
 * @vitest-environment jsdom
 */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinkedRuns } from "./TicketRelatedLists.jsx";
import { listRuns } from "../services/api";

vi.mock("../services/api", () => ({
  getCases: vi.fn(async () => ({ items: [] })),
  getTickets: vi.fn(async () => ({ items: [] })),
  linkCaseRequirement: vi.fn(),
  unlinkCaseRequirement: vi.fn(),
  listRuns: vi.fn(),
  linkRunRequirement: vi.fn(),
  unlinkRunRequirement: vi.fn(),
}));

let container = null;
let root = null;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listRuns.mockResolvedValue([
    {
      run_id: "R-LOGIN",
      name: "Login smoke",
      total_cases: 10,
      passed: 7,
      failed: 2,
      skipped: 1,
      status: "failed",
    },
  ]);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  vi.clearAllMocks();
});

describe("LinkedRuns", () => {
  it("shows the same run status and pass/fail counts as release linked runs", async () => {
    await act(async () => {
      root.render(
        createElement(LinkedRuns, {
          ticketId: "GITO-BUG001",
          repoSlug: "demo",
          onNavigateToRun: () => {},
          editable: true,
        }),
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Covered by runs");
    expect(container.textContent).toContain("Login smoke");
    expect(container.textContent).toContain("Fail");
    expect(container.textContent).toContain("Pass");
    expect(container.textContent).toContain("7");
    expect(container.textContent).toContain("2");
    expect(container.querySelector("[title='7 passed']")).toBeTruthy();
    expect(container.querySelector("[title='2 failed']")).toBeTruthy();
  });
});

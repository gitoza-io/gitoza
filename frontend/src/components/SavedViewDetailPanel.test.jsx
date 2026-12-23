/**
 * @vitest-environment jsdom
 */
import { act, createElement, forwardRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SavedViewDetailPanel from "./SavedViewDetailPanel.jsx";

vi.mock("../services/api", () => ({
  getCaseFilters: vi.fn(async () => ({})),
  getDashboardSummary: vi.fn(async () => ({ projects: [] })),
  getTicketFilters: vi.fn(async () => ({ statuses: ["open"], tags: ["smoke"] })),
  listTicketProjects: vi.fn(async () => []),
}));

vi.mock("./BodyMarkdownEditor", () => ({
  default: forwardRef(() => null),
}));

let container = null;
let root = null;

const view = {
  id: "V-000001",
  name: "Open tickets",
  entity: "tickets",
  project: "alpha",
  file_path: ".gitoza/views/V-000001.md",
  filters: { status: "open", tags: ["smoke", "api"], q: "login" },
  body: "",
};

function renderPanel(props = {}) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      createElement(SavedViewDetailPanel, {
        view,
        ticketFilterOptions: { statuses: ["open"], tags: ["smoke", "api"] },
        caseFilterOptions: {},
        onSave: vi.fn(),
        ...props,
      }),
    );
  });
}

function buttonByLabel(label) {
  return [...container.querySelectorAll("[aria-label]")].find(
    (el) => el.getAttribute("aria-label") === label,
  );
}

function chipByAriaPrefix(prefix) {
  return [...container.querySelectorAll('[role="button"]')].find((el) =>
    String(el.getAttribute("aria-label") || "").startsWith(prefix),
  );
}

beforeEach(() => {
  HTMLElement.prototype.scrollTo = () => {};
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
});

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  document.body.querySelectorAll("[role='listbox']").forEach((el) => el.remove());
});

describe("SavedViewDetailPanel filter chips", () => {
  it("keeps Applies to without a remove control and adds hover remove on set filters", () => {
    renderPanel();
    expect(chipByAriaPrefix("Applies to:")).toBeTruthy();
    expect(buttonByLabel("Remove Applies to filter")).toBeUndefined();
    expect(buttonByLabel("Remove Project filter")).toBeTruthy();
    expect(buttonByLabel("Remove Status filter")).toBeTruthy();
    expect(buttonByLabel("Remove Tag filter")).toBeTruthy();
    expect(buttonByLabel("Remove Free text filter")).toBeTruthy();
  });

  it("opens the status editor without a Clear option", async () => {
    renderPanel();
    const chip = chipByAriaPrefix("Status:");
    act(() => {
      chip.click();
    });
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
    });
    const options = [...document.querySelectorAll('[role="option"]')].map((el) =>
      String(el.textContent || "").trim(),
    );
    expect(options).toContain("Open");
    expect(options).not.toContain("Clear");
  });

  it("removes a status chip without opening its editor", async () => {
    renderPanel();
    const remove = buttonByLabel("Remove Status filter");
    act(() => {
      remove.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      remove.click();
    });
    expect(chipByAriaPrefix("Status:")).toBeUndefined();
    expect(buttonByLabel("Remove Status filter")).toBeUndefined();
    expect(document.querySelector('[aria-label="Set Status"]')).toBeNull();

    act(() => {
      buttonByLabel("Add filter").click();
    });
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
    });
    const suggestions = [...document.querySelectorAll('[aria-label="Suggestions"] [role="option"]')].map(
      (el) => String(el.textContent || "").trim(),
    );
    expect(suggestions).toContain("Status");
  });

  it("clears project to all projects and removes the whole tag filter", () => {
    renderPanel();
    act(() => {
      buttonByLabel("Remove Project filter").click();
    });
    expect(chipByAriaPrefix("Project:")).toBeUndefined();
    expect(buttonByLabel("Remove Project filter")).toBeUndefined();

    act(() => {
      buttonByLabel("Remove Tag filter").click();
    });
    expect(buttonByLabel("Remove Tag filter")).toBeUndefined();
    expect(container.textContent).not.toContain("smoke");
    expect(container.textContent).toContain("login");
  });
});

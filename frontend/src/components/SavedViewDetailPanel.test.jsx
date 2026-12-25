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
  file_path: ".gitoza/filters/V-000001.md",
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
        ticketFilterOptions: {
          statuses: ["open"],
          tags: ["smoke", "api"],
          assigned_to: ["ada"],
          param_keys: ["sprint"],
          param_values_by_key: { sprint: ["33"] },
        },
        caseFilterOptions: {},
        onSave: vi.fn(),
        ...props,
      }),
    );
  });
}

function buttonByLabel(label, root = container) {
  return [...root.querySelectorAll("[aria-label]")].find(
    (el) => el.getAttribute("aria-label") === label,
  );
}

function chipByAriaPrefix(prefix) {
  return [...container.querySelectorAll('[role="button"]')].find((el) =>
    String(el.getAttribute("aria-label") || "").startsWith(prefix),
  );
}

function chipByLabel(label) {
  return [...container.querySelectorAll('[role="button"]')].find(
    (el) => el.getAttribute("aria-label") === label,
  );
}

function setInputValue(input, value) {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set;
  act(() => {
    nativeInputValueSetter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function waitForPopover() {
  await act(async () => {
    await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => requestAnimationFrame(r));
  });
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
    expect(chipByLabel("Status").querySelector("svg")).toBeTruthy();
  });

  it("opens the status editor with search and without a Clear option", async () => {
    renderPanel();
    const chip = chipByLabel("Status");
    act(() => {
      chip.click();
    });
    await waitForPopover();
    expect(document.querySelector('[aria-label="Filter value"]')).toBeTruthy();
    const options = [...document.querySelectorAll('[aria-label="Filter values"] [role="option"]')].map(
      (el) => String(el.textContent || "").trim(),
    );
    expect(options).toContain("Open");
    expect(options).not.toContain("Clear");
    expect(document.querySelector('[aria-label="Filter values"] svg')).toBeTruthy();
  });

  it("removes a status chip without opening its editor", async () => {
    renderPanel();
    const remove = buttonByLabel("Remove Status filter");
    act(() => {
      remove.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      remove.click();
    });
    expect(chipByLabel("Status")).toBeUndefined();
    expect(buttonByLabel("Remove Status filter")).toBeUndefined();
    expect(document.querySelector('[aria-label="Filter value"]')).toBeNull();

    act(() => {
      buttonByLabel("Add filter").click();
    });
    await waitForPopover();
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
    expect(chipByLabel("Project")).toBeUndefined();
    expect(buttonByLabel("Remove Project filter")).toBeUndefined();

    act(() => {
      buttonByLabel("Remove Tag filter").click();
    });
    expect(buttonByLabel("Remove Tag filter")).toBeUndefined();
    expect(container.textContent).not.toContain("smoke");
    expect(container.textContent).toContain("login");
  });

  it("keeps assigned-to and custom-field chips after the value is cleared", async () => {
    renderPanel({
      view: {
        ...view,
        filters: { assigned_to: "ada", sprint: "33" },
      },
    });

    act(() => {
      chipByLabel("Assigned to").click();
    });
    await waitForPopover();
    const assignedInput = document.querySelector('[aria-label="Filter value"]');
    setInputValue(assignedInput, "");
    act(() => {
      assignedInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(chipByLabel("Assigned to")).toBeTruthy();
    expect(buttonByLabel("Remove Assigned to filter")).toBeTruthy();
    expect(container.textContent).toContain("+ Assigned to");

    act(() => {
      chipByLabel("sprint").click();
    });
    await waitForPopover();
    const sprintInput = document.querySelector('[aria-label="Filter value"]');
    setInputValue(sprintInput, "");
    act(() => {
      sprintInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(chipByLabel("sprint")).toBeTruthy();
    expect(buttonByLabel("Remove sprint filter")).toBeTruthy();
  });

  it("shows type and status icons and colored priority on chips", () => {
    renderPanel({
      view: {
        ...view,
        filters: { type: "bug", status: "open", priority: "high" },
      },
    });
    expect(chipByLabel("Type").querySelector("svg")).toBeTruthy();
    expect(chipByLabel("Status").querySelector("svg")).toBeTruthy();
    expect(chipByLabel("Priority").textContent).toContain("High");
    expect(chipByLabel("Priority").innerHTML).toContain("text-red-600");
  });

  it("keeps the tag chip after the last tag is removed", async () => {
    renderPanel({
      view: {
        ...view,
        filters: { tags: ["smoke"] },
      },
    });
    act(() => {
      chipByLabel("Tag").click();
    });
    await waitForPopover();
    act(() => {
      buttonByLabel("Remove tag smoke", document).click();
    });
    expect(chipByLabel("Tag")).toBeTruthy();
    expect(buttonByLabel("Remove Tag filter")).toBeTruthy();
    expect(container.textContent).not.toContain("smoke");
  });
});

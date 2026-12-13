/**
 * @vitest-environment jsdom
 */
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveReleaseById, searchReleasesForLink } from "../utils/releaseLinks";
import TicketReleaseInput from "./TicketReleaseInput.jsx";

vi.mock("../utils/releaseLinks", () => ({
  formatReleaseSuggestionLabel: (r) => r?.release_id || "",
  resolveReleaseById: vi.fn(async () => null),
  searchReleasesForLink: vi.fn(async () => []),
}));

let container = null;
let root = null;

function renderInput(props) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(createElement(TicketReleaseInput, props));
  });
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

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
});

beforeEach(() => {
  resolveReleaseById.mockReset();
  searchReleasesForLink.mockReset();
  resolveReleaseById.mockResolvedValue(null);
  searchReleasesForLink.mockResolvedValue([]);
});

describe("TicketReleaseInput clear before navigate/view", () => {
  it("selects the current release on focus so Delete can replace it", async () => {
    renderInput({
      value: "demo/1.0.0",
      onChange: vi.fn(),
      repoSlug: "demo",
    });
    const input = container.querySelector("input");
    act(() => {
      input.focus();
    });
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("demo/1.0.0".length);
  });

  it("does not persist empty while typing so the search field can stay open", () => {
    const onChange = vi.fn();
    renderInput({
      value: "demo/1.0.0",
      onChange,
      repoSlug: "demo",
    });
    const input = container.querySelector("input");
    act(() => {
      input.focus();
    });
    setInputValue(input, "");
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe("");
  });

  it("commits clear synchronously on blur and calls onBlur (no 150ms wait)", () => {
    const onChange = vi.fn();
    const onBlur = vi.fn();
    renderInput({
      value: "demo/1.0.0",
      onChange,
      onBlur,
      repoSlug: "demo",
    });
    const input = container.querySelector("input");
    act(() => {
      input.focus();
    });
    setInputValue(input, "");
    expect(onChange).not.toHaveBeenCalled();
    act(() => {
      input.blur();
    });
    expect(onChange).toHaveBeenCalledWith("");
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("commits clear on unmount when parent value was not yet updated", () => {
    const onChange = vi.fn();
    renderInput({
      value: "demo/1.0.0",
      onChange,
      repoSlug: "demo",
    });
    const input = container.querySelector("input");
    act(() => {
      input.focus();
    });
    setInputValue(input, "");
    expect(onChange).not.toHaveBeenCalled();
    // value prop still "demo/1.0.0" (parent has not re-rendered); draft is "".
    act(() => {
      root.unmount();
      root = null;
    });
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("calls onBlur after picking a suggestion so the popover can close", async () => {
    const onChange = vi.fn();
    const onBlur = vi.fn();
    searchReleasesForLink.mockResolvedValue([
      { release_id: "demo/1.0.0", file_path: "releases/demo/1.0.0.md" },
    ]);
    renderInput({ value: "", onChange, onBlur, repoSlug: "demo" });
    const input = container.querySelector("input");
    act(() => {
      input.focus();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    const optionBtn = document.querySelector('[role="listbox"] button');
    expect(optionBtn).toBeTruthy();
    act(() => {
      optionBtn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith("demo/1.0.0");
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(onBlur).toHaveBeenCalled();
  });
});

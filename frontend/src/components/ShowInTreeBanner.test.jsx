/**
 * @vitest-environment jsdom
 */
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import ShowInTreeBanner from "./ShowInTreeBanner.jsx";

let container = null;
let root = null;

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

describe("ShowInTreeBanner", () => {
  it("clears the hiding filter when Show in tree is clicked", () => {
    const onShow = vi.fn();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(createElement(ShowInTreeBanner, { onShow }));
    });
    expect(container.textContent).toContain("hidden by the current filter");
    const button = [...container.querySelectorAll("button")].find(
      (el) => el.textContent === "Show in tree",
    );
    expect(button).toBeTruthy();
    act(() => {
      button.click();
    });
    expect(onShow).toHaveBeenCalledTimes(1);
  });
});

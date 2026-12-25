/**
 * @vitest-environment jsdom
 */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  METADATA_VALUE_SLOT_CLS,
  MetadataInlineEditChip,
  MetadataLinkEditChip,
} from "./MetadataField.jsx";

let container = null;
let root = null;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

describe("metadata chip alignment", () => {
  it("gives inline and link chips the same value-slot layout", () => {
    act(() => {
      root.render(
        createElement(
          "div",
          { className: "flex flex-wrap items-stretch gap-x-1 gap-y-1" },
          createElement(MetadataInlineEditChip, {
            label: "Assignee",
            display: createElement("span", null, "Gitoza Tester"),
          }),
          createElement(MetadataLinkEditChip, {
            label: "Release",
            hasValue: true,
            linkContent: createElement("span", null, "Gitoza_handbook · 1.1.4"),
          }),
          createElement(MetadataLinkEditChip, {
            label: "Covers",
            className: "min-w-[12rem]",
            hasValue: true,
            linkContent: createElement(
              "div",
              { className: "inline-flex max-w-full flex-wrap items-center gap-1" },
              createElement("span", null, "GITO-BUG001"),
            ),
          }),
        ),
      );
    });

    const chips = [...container.firstElementChild.children].filter((el) =>
      ["Assignee", "Release", "Covers"].includes(el.children[0]?.textContent),
    );
    expect(chips).toHaveLength(3);

    for (const chip of chips) {
      expect(chip.className).toContain("self-stretch");
      expect(chip.className).not.toContain("self-start");
      const valueSlot = chip.children[1];
      for (const token of METADATA_VALUE_SLOT_CLS.split(" ")) {
        expect(valueSlot.className.split(/\s+/)).toContain(token);
      }
    }
  });
});

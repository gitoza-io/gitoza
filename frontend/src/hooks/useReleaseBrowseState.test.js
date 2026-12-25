/**
 * @vitest-environment jsdom
 */
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useReleaseBrowseState } from "./useReleaseBrowseState";
import { releaseTreePathForProject, releaseTreePathForRelease } from "../utils/releaseTree";

let latest = null;
let container = null;
let root = null;

function TestHost(props) {
  latest = useReleaseBrowseState(props);
  return null;
}

beforeEach(() => {
  latest = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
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
});

describe("useReleaseBrowseState", () => {
  it("expands the ticket release when selectedTicketReleaseId is provided", async () => {
    const projectPath = releaseTreePathForProject("app");
    const releasePath = releaseTreePathForRelease("app/v1");
    const tree = [
      {
        name: "app",
        directory_path: projectPath,
        children: [
          {
            name: "v1",
            directory_path: releasePath,
            release_id: "app/v1",
            tickets: [],
            children: [],
          },
        ],
      },
    ];

    await act(async () => {
      root.render(
        createElement(TestHost, {
          tree,
          selectedTicketPath: ".gitoza/tasks/tickets/app/T-1.md",
          selectedTicketReleaseId: "app/v1",
        }),
      );
    });

    expect(latest.expanded.has(projectPath)).toBe(true);
    expect(latest.expanded.has(releasePath)).toBe(true);
  });
});

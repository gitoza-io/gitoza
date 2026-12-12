import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import JunitResultsEmptyGuide, {
  testResultsImportExamplePath,
} from "./JunitResultsEmptyGuide.jsx";

describe("testResultsImportExamplePath", () => {
  it("uses workspace slug and run-folder example", () => {
    expect(testResultsImportExamplePath("acme")).toBe(
      "acme/test_results/run-987/junit.xml",
    );
  });

  it("falls back to placeholder slug", () => {
    expect(testResultsImportExamplePath("")).toBe(
      "{workspace_slug}/test_results/run-987/junit.xml",
    );
  });
});

describe("JunitResultsEmptyGuide", () => {
  it("renders folder empty guidance with example path and Help", () => {
    const html = renderToStaticMarkup(
      createElement(JunitResultsEmptyGuide, {
        repoSlug: "acme",
        variant: "folder",
        storageSyncConfigured: false,
      }),
    );
    expect(html).toContain("Nothing found in this folder");
    expect(html).toContain("acme/test_results/run-987/junit.xml");
    expect(html).toContain("Help");
  });

  it("renders import empty guidance", () => {
    const html = renderToStaticMarkup(
      createElement(JunitResultsEmptyGuide, {
        repoSlug: "acme",
        variant: "import",
        storageSyncConfigured: true,
        onImport: () => {},
      }),
    );
    expect(html).toContain("Nothing found under test_results");
    expect(html).toContain("Import again");
  });
});

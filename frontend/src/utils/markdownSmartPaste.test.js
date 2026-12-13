import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  choosePastePayload,
  htmlHasStructure,
  htmlToMarkdown,
  loadMarkdownEditFlavor,
  looksLikeMarkdown,
  MARKDOWN_EDIT_FLAVOR_KEY,
  MARKDOWN_EDITOR_MODE_KEY,
  normalizeMarkdownEditFlavor,
  normalizeMarkdownEditorMode,
  saveMarkdownEditFlavor,
} from "./markdownSmartPaste";

describe("normalizeMarkdownEditorMode", () => {
  it("defaults unknown values to view", () => {
    expect(normalizeMarkdownEditorMode(null)).toBe("view");
    expect(normalizeMarkdownEditorMode("fancy")).toBe("view");
    expect(normalizeMarkdownEditorMode("markdown")).toBe("markdown");
    expect(normalizeMarkdownEditorMode("normal")).toBe("normal");
    expect(normalizeMarkdownEditorMode("view")).toBe("view");
  });
});

describe("normalizeMarkdownEditFlavor", () => {
  it("defaults unknown and view to normal", () => {
    expect(normalizeMarkdownEditFlavor(null)).toBe("normal");
    expect(normalizeMarkdownEditFlavor("view")).toBe("normal");
    expect(normalizeMarkdownEditFlavor("fancy")).toBe("normal");
    expect(normalizeMarkdownEditFlavor("markdown")).toBe("markdown");
    expect(normalizeMarkdownEditFlavor("normal")).toBe("normal");
  });
});

describe("loadMarkdownEditFlavor / saveMarkdownEditFlavor", () => {
  /** @type {Map<string, string>} */
  let store;

  beforeEach(() => {
    store = new Map();
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => {
        store.set(key, String(value));
      },
      removeItem: (key) => {
        store.delete(key);
      },
    };
  });

  afterEach(() => {
    store?.clear();
  });

  it("defaults to normal when empty", () => {
    expect(loadMarkdownEditFlavor()).toBe("normal");
  });

  it("persists normal and markdown flavors", () => {
    saveMarkdownEditFlavor("markdown");
    expect(localStorage.getItem(MARKDOWN_EDIT_FLAVOR_KEY)).toBe("markdown");
    expect(loadMarkdownEditFlavor()).toBe("markdown");
    saveMarkdownEditFlavor("normal");
    expect(loadMarkdownEditFlavor()).toBe("normal");
  });

  it("migrates legacy editor mode key and ignores view", () => {
    localStorage.setItem(MARKDOWN_EDITOR_MODE_KEY, "markdown");
    expect(loadMarkdownEditFlavor()).toBe("markdown");
    expect(localStorage.getItem(MARKDOWN_EDIT_FLAVOR_KEY)).toBe("markdown");

    localStorage.removeItem(MARKDOWN_EDIT_FLAVOR_KEY);
    localStorage.setItem(MARKDOWN_EDITOR_MODE_KEY, "view");
    expect(loadMarkdownEditFlavor()).toBe("normal");
  });
});

describe("looksLikeMarkdown", () => {
  it("detects AI-style Markdown plain text", () => {
    const plain = `## Summary\n\n- First item\n- Second item\n\n\`\`\`js\nconsole.log(1)\n\`\`\``;
    expect(looksLikeMarkdown(plain)).toBe(true);
  });

  it("rejects plain prose", () => {
    expect(looksLikeMarkdown("Just a sentence without structure.")).toBe(false);
    expect(looksLikeMarkdown("")).toBe(false);
  });

  it("detects GFM pipe tables", () => {
    const table = `| Col A | Col B |
| --- | --- |
| one | two |`;
    expect(looksLikeMarkdown(table)).toBe(true);
  });

  it("rejects prose with a single pipe", () => {
    expect(looksLikeMarkdown("Use option A | option B carefully.")).toBe(false);
  });
});

describe("htmlHasStructure", () => {
  it("detects ChatGPT-like HTML lists and headings", () => {
    const html = `<h2>Summary</h2><ul><li>First</li><li>Second</li></ul>`;
    expect(htmlHasStructure(html)).toBe(true);
  });

  it("ignores naked span wrappers", () => {
    expect(htmlHasStructure(`<span style="color:red">hello</span>`)).toBe(false);
  });
});

describe("htmlToMarkdown", () => {
  it("converts headings and lists", () => {
    const md = htmlToMarkdown(`<h2>Summary</h2><ul><li>First</li><li>Second</li></ul>`);
    expect(md).toContain("## Summary");
    expect(md).toMatch(/-\s+First/);
    expect(md).toMatch(/-\s+Second/);
  });
});

describe("choosePastePayload", () => {
  const structuredHtml = `<h2>Title</h2><ul><li>One</li><li>Two</li></ul>`;
  const flatPlain = "Title\nOne\nTwo";

  it("markdown mode always uses plain text", () => {
    expect(
      choosePastePayload({
        mode: "markdown",
        plain: flatPlain,
        html: structuredHtml,
      }),
    ).toBe(flatPlain);
  });

  it("normal mode keeps already-Markdown plain", () => {
    const mdPlain = "## Title\n\n- One\n- Two";
    expect(
      choosePastePayload({
        mode: "normal",
        plain: mdPlain,
        html: structuredHtml,
      }),
    ).toBe(mdPlain);
  });

  it("normal mode converts structured HTML when plain is flat", () => {
    const result = choosePastePayload({
      mode: "normal",
      plain: flatPlain,
      html: structuredHtml,
    });
    expect(result).toContain("## Title");
    expect(result).toMatch(/-\s+One/);
  });

  it("normal mode falls back to plain when html is empty", () => {
    expect(
      choosePastePayload({
        mode: "normal",
        plain: "hello",
        html: "",
      }),
    ).toBe("hello");
  });

  it("normal mode keeps GFM table plain over Cursor-like paragraph HTML", () => {
    const tablePlain = `| Col A | Col B |
| --- | --- |
| one | two |`;
    const cursorHtml = `<p>| Col A | Col B |</p><p>| --- | --- |</p><p>| one | two |</p>`;
    const result = choosePastePayload({
      mode: "normal",
      plain: tablePlain,
      html: cursorHtml,
    });
    expect(result).toBe(tablePlain);
    expect(result).not.toMatch(/\|\s*\n\n\s*\|/);
  });

  it("handles empty clipboard", () => {
    expect(choosePastePayload({ mode: "normal", plain: "", html: "" })).toBe("");
  });
});

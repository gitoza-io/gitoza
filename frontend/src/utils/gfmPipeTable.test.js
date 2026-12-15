import { describe, expect, it } from "vitest";
import {
  canonicalizeGfmPipeTablesForCompare,
  escapeWikiLinkPipesForGfm,
  isTableSeparatorRow,
  parsePipeTableRow,
} from "./gfmPipeTable";
import { normalizeMarkdownForCompare } from "./visualMarkdownExtensions";

describe("parsePipeTableRow", () => {
  it("returns null when line is not a pipe row", () => {
    expect(parsePipeTableRow("plain")).toBeNull();
    expect(parsePipeTableRow("")).toBeNull();
  });

  it("splits normal cells", () => {
    expect(parsePipeTableRow("| A | B |")).toEqual(["A", "B"]);
  });

  it("keeps bare wiki links in one cell", () => {
    expect(parsePipeTableRow("| See [[T-1]] |")).toEqual(["See [[T-1]]"]);
  });

  it("does not split on | inside labeled wiki links", () => {
    expect(parsePipeTableRow("| See [[T-1|Fix login]] | next |")).toEqual([
      "See [[T-1|Fix login]]",
      "next",
    ]);
  });

  it("handles wiki: targets with labels", () => {
    expect(parsePipeTableRow("| [[wiki:W-1|Title]] |")).toEqual([
      "[[wiki:W-1|Title]]",
    ]);
  });

  it("allows two wiki links in one cell", () => {
    expect(
      parsePipeTableRow("| [[T-1|A]] and [[wiki:W-2|B]] | C |"),
    ).toEqual(["[[T-1|A]] and [[wiki:W-2|B]]", "C"]);
  });

  it("supports rows without trailing |", () => {
    expect(parsePipeTableRow("| [[T-1|X]] | Y")).toEqual(["[[T-1|X]]", "Y"]);
  });

  it("treats \\| as a literal pipe outside wiki links", () => {
    expect(parsePipeTableRow("| a\\|b | c |")).toEqual(["a|b", "c"]);
  });
});

describe("isTableSeparatorRow", () => {
  it("detects GFM separator rows", () => {
    expect(isTableSeparatorRow("|---|---|")).toBe(true);
    expect(isTableSeparatorRow("| :--- | ---: |")).toBe(true);
    expect(isTableSeparatorRow("| A | B |")).toBe(false);
  });
});

describe("escapeWikiLinkPipesForGfm", () => {
  it("escapes | inside wiki links", () => {
    expect(escapeWikiLinkPipesForGfm("| See [[T-1|X]] |")).toBe(
      "| See [[T-1\\|X]] |",
    );
  });

  it("does not double-escape already escaped pipes", () => {
    expect(escapeWikiLinkPipesForGfm("[[T-1\\|X]]")).toBe("[[T-1\\|X]]");
  });

  it("leaves fenced code unchanged", () => {
    const md = "```\n[[T-1|X]]\n```\n| [[T-2|Y]] |";
    expect(escapeWikiLinkPipesForGfm(md)).toBe(
      "```\n[[T-1|X]]\n```\n| [[T-2\\|Y]] |",
    );
  });

  it("leaves single-backtick inline code unchanged", () => {
    expect(escapeWikiLinkPipesForGfm("Do not put `[[id|label]]`")).toBe(
      "Do not put `[[id|label]]`",
    );
  });

  it("leaves double-backtick inline code unchanged", () => {
    expect(escapeWikiLinkPipesForGfm("Do not put ``[[id|label]]``")).toBe(
      "Do not put ``[[id|label]]``",
    );
  });

  it("still escapes prose wiki links next to inline code", () => {
    expect(
      escapeWikiLinkPipesForGfm("See [[T-1|X]] and `[[id|label]]`"),
    ).toBe("See [[T-1\\|X]] and `[[id|label]]`");
  });

  it("returns empty for nullish", () => {
    expect(escapeWikiLinkPipesForGfm(null)).toBe("");
    expect(escapeWikiLinkPipesForGfm("")).toBe("");
  });
});

describe("canonicalizeGfmPipeTablesForCompare", () => {
  const compact = `| View | What you do |
|------|-------------|
| **Tickets** | Browse tickets |`;

  const padded = `| View         | What you do     |
| ------------ | --------------- |
| **Tickets**  | Browse tickets  |`;

  it("collapses padded TipTap-style tables to compact form", () => {
    expect(canonicalizeGfmPipeTablesForCompare(padded)).toBe(
      canonicalizeGfmPipeTablesForCompare(compact),
    );
  });

  it("drops blank lines immediately around tables", () => {
    const withBlanks = `## Planning

${padded}

## Testing`;
    const tight = `## Planning
${compact}
## Testing`;
    expect(canonicalizeGfmPipeTablesForCompare(withBlanks)).toBe(
      canonicalizeGfmPipeTablesForCompare(tight),
    );
  });

  it("preserves alignment colons on separators", () => {
    const left = canonicalizeGfmPipeTablesForCompare(
      `| A | B |\n| :--- | ---: |\n| 1 | 2 |`,
    );
    expect(left).toContain("| :--- | ---: |");
  });

  it("leaves fenced code tables unchanged", () => {
    const md = "```\n| A | B |\n| --- | --- |\n| 1 | 2 |\n```";
    expect(canonicalizeGfmPipeTablesForCompare(md)).toBe(md);
  });
});

describe("normalizeMarkdownForCompare tables", () => {
  it("treats compact and padded tables as equal", () => {
    const compact = `| View | What you do |
|------|-------------|
| **Tickets** | Browse and edit ticket YAML under \`.gitoza/tasks/tickets/\` |
| **Releases** | Project-scoped release files and linked tickets |
| **Library** | Nested wiki folders and pages under \`.gitoza/wiki/\` |`;

    const padded = `| View         | What you do                                                |
| ------------ | ---------------------------------------------------------- |
| **Tickets**  | Browse and edit ticket YAML under \`.gitoza/tasks/tickets/\` |
| **Releases** | Project-scoped release files and linked tickets            |
| **Library**  | Nested wiki folders and pages under \`.gitoza/wiki/\`        |`;

    expect(normalizeMarkdownForCompare(compact)).toBe(
      normalizeMarkdownForCompare(padded),
    );
  });

  it("treats padded tables with surrounding blank lines as equal to compact", () => {
    const compact = `## Planning
| View | What you do |
|------|-------------|
| **Tickets** | Browse tickets |
## Testing`;

    const padded = `## Planning

| View         | What you do     |
| ------------ | --------------- |
| **Tickets**  | Browse tickets  |

## Testing`;

    expect(normalizeMarkdownForCompare(compact)).toBe(
      normalizeMarkdownForCompare(padded),
    );
  });

  it("does not treat real cell content changes as equal", () => {
    const a = `| View | What you do |
|------|-------------|
| **Tickets** | Browse tickets |`;
    const b = `| View | What you do |
|------|-------------|
| **Tickets** | Browse cases |`;
    expect(normalizeMarkdownForCompare(a)).not.toBe(
      normalizeMarkdownForCompare(b),
    );
  });
});

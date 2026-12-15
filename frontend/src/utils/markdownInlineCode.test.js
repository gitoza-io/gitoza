import { describe, expect, it } from "vitest";
import {
  canonicalizeInlineCodeSpansForCompare,
  mapLineOutsideInlineCode,
} from "./markdownInlineCode";

describe("mapLineOutsideInlineCode", () => {
  it("maps prose only", () => {
    expect(
      mapLineOutsideInlineCode("a [[T-1|X]] and `keep|me`", (p) =>
        p.replace(/\|/g, "!"),
      ),
    ).toBe("a [[T-1!X]] and `keep|me`");
  });
});

describe("canonicalizeInlineCodeSpansForCompare", () => {
  it("collapses equivalent fence lengths when content has no backticks", () => {
    expect(canonicalizeInlineCodeSpansForCompare("`x`")).toBe("`x`");
    expect(canonicalizeInlineCodeSpansForCompare("``x``")).toBe("`x`");
    expect(canonicalizeInlineCodeSpansForCompare("`` x ``")).toBe("`x`");
  });

  it("keeps longer fences when content contains backticks", () => {
    expect(canonicalizeInlineCodeSpansForCompare("`` `x` ``")).toBe(
      "`` `x` ``",
    );
  });

  it("leaves fenced code blocks unchanged", () => {
    const md = "```\n``x``\n```";
    expect(canonicalizeInlineCodeSpansForCompare(md)).toBe(md);
  });
});

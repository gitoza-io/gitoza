import { describe, expect, it } from "vitest";
import { formatAssigneeShort } from "./formatAssigneeShort";

describe("formatAssigneeShort", () => {
  it("returns an em dash for empty values", () => {
    expect(formatAssigneeShort(null)).toBe("—");
    expect(formatAssigneeShort(undefined)).toBe("—");
    expect(formatAssigneeShort("")).toBe("—");
    expect(formatAssigneeShort("   ")).toBe("—");
  });

  it("keeps a single token as-is", () => {
    expect(formatAssigneeShort("alice")).toBe("alice");
    expect(formatAssigneeShort("Gitoza")).toBe("Gitoza");
  });

  it("shortens two or more tokens to First L.", () => {
    expect(formatAssigneeShort("Gitoza Tester")).toBe("Gitoza T.");
    expect(formatAssigneeShort("Ada Lovelace Byron")).toBe("Ada B.");
  });

  it("truncates a long first name before the last initial", () => {
    // "Alexandrina" is 11 chars → first 9 + ellipsis
    expect(formatAssigneeShort("Alexandrina Henderson")).toBe("Alexandri… H.");
  });
});

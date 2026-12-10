import { describe, expect, it } from "vitest";
import {
  DEFAULT_TICKET_SORT_MODE,
  TICKET_SORT_OPTIONS,
  ticketSortParams,
  ticketSortRequiresResortOnStatusChange,
} from "./ticketSort";

describe("TICKET_SORT_OPTIONS", () => {
  it("exposes only recent and assignee", () => {
    expect(TICKET_SORT_OPTIONS.map((o) => o.value)).toEqual(["recent", "assignee"]);
    expect(TICKET_SORT_OPTIONS.find((o) => o.value === "assignee")?.label).toBe("Assignee");
  });
});

describe("ticketSortParams", () => {
  it("defaults to recently updated", () => {
    expect(ticketSortParams(DEFAULT_TICKET_SORT_MODE)).toEqual({
      sort_by: "updated_at",
      sort_dir: "desc",
    });
    expect(ticketSortParams(null)).toEqual({
      sort_by: "updated_at",
      sort_dir: "desc",
    });
    expect(ticketSortParams("unknown")).toEqual({
      sort_by: "updated_at",
      sort_dir: "desc",
    });
  });

  it("maps assignee to assigned_to (status is secondary on the backend)", () => {
    expect(ticketSortParams("assignee")).toEqual({
      sort_by: "assigned_to",
      sort_dir: "asc",
    });
  });
});

describe("ticketSortRequiresResortOnStatusChange", () => {
  it("is true only for assignee mode", () => {
    expect(ticketSortRequiresResortOnStatusChange("assignee")).toBe(true);
    expect(ticketSortRequiresResortOnStatusChange("status")).toBe(false);
    expect(ticketSortRequiresResortOnStatusChange("recent")).toBe(false);
    expect(ticketSortRequiresResortOnStatusChange(null)).toBe(false);
  });
});

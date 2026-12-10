import { describe, expect, it } from "vitest";
import {
  DEFAULT_TICKET_SORT_MODE,
  ticketSortParams,
  ticketSortRequiresResortOnStatusChange,
} from "./ticketSort";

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

  it("maps assignee and status standup modes", () => {
    expect(ticketSortParams("assignee")).toEqual({
      sort_by: "assigned_to",
      sort_dir: "asc",
    });
    expect(ticketSortParams("status")).toEqual({
      sort_by: "status",
      sort_dir: "asc",
    });
  });
});

describe("ticketSortRequiresResortOnStatusChange", () => {
  it("is true only for assignee/status modes", () => {
    expect(ticketSortRequiresResortOnStatusChange("assignee")).toBe(true);
    expect(ticketSortRequiresResortOnStatusChange("status")).toBe(true);
    expect(ticketSortRequiresResortOnStatusChange("recent")).toBe(false);
    expect(ticketSortRequiresResortOnStatusChange(null)).toBe(false);
  });
});

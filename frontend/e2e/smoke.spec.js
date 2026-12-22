import { expect, test } from "@playwright/test";
import { openApp } from "./helpers.js";

test("AGB overlay can be accepted", async ({ page }) => {
  await openApp(page, "agb-pending");
  await expect(
    page.getByRole("heading", { name: "Please review and accept to continue" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Please review and accept to continue" }),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Connect Repository" })).toBeVisible();
});

test("empty backend shows the connect wizard", async ({ page }) => {
  await openApp(page, "empty");
  await expect(page.getByRole("heading", { name: "Connect Repository" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Try playground — no remote repository" }),
  ).toBeVisible();
});

test("workspace opens a fixture test case", async ({ page }) => {
  await openApp(page, "workspace");
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();
  await page.getByRole("button", { name: "Test Repository" }).click();
  await expect(page.getByRole("heading", { name: "Test Repository" })).toBeVisible();
  await page.getByRole("button", { name: "Login TC-1" }).click();
  await expect(page.getByRole("button", { name: "Test case title" })).toHaveText("Login");
  await expect(page.getByText("Sign in with a valid account.")).toBeVisible();
});

test("team filters catalog opens from Tickets and Test Repository", async ({ page }) => {
  await openApp(page, "workspace");
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();

  await page.getByRole("button", { name: "Filter tickets" }).click();
  const ticketSearch = page.getByPlaceholder("priority: high · status: open · free text");
  await expect(ticketSearch).toBeVisible();
  await ticketSearch.fill("status: open");
  await ticketSearch.press("Enter");
  await page.getByRole("button", { name: "Save current" }).click();
  await page.getByLabel("Saved search name").fill("Open tickets");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open tickets", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Team filters" }).click();
  await expect(page.getByText("Active sprint")).toBeVisible();
  await expect(page.getByText("High priority tests")).toBeVisible();
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("heading", { name: "New team filter" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Open work");
  await page.getByLabel("Status", { exact: true }).selectOption("open");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Open work" })).toBeVisible();

  await page.locator('[aria-label="Open Active sprint"]').click();
  await expect(page.getByPlaceholder("priority: high · status: open · free text")).toBeVisible();

  await page.getByRole("button", { name: "Team filters" }).click();
  await page.locator('[aria-label="Open High priority tests"]').click();
  await expect(page.getByRole("heading", { name: "Test Repository" })).toBeVisible();
  await expect(page.getByPlaceholder("priority: high · tag: smoke · free text")).toBeVisible();

  await page.getByRole("button", { name: "Login TC-1" }).click();
  await expect(page.getByRole("button", { name: "Test case title" })).toHaveText("Login");
  await page.getByRole("button", { name: "Team filters" }).click();
  await expect(page.getByText("Active sprint")).toBeVisible();
  await expect(page.getByRole("button", { name: "Login TC-1" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Test case title" })).toHaveText("Login");
});

test("sidebar can switch Tickets, Wiki, and Test Run", async ({ page }) => {
  await openApp(page, "workspace");
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();

  await page.getByRole("button", { name: "Wiki" }).click();
  await expect(page.getByRole("heading", { name: "Wiki" })).toBeVisible();

  await page.getByRole("button", { name: "Test Run" }).click();
  await expect(page.getByRole("heading", { name: "Test runs" })).toBeVisible();
  await expect(page.getByText("No test runs yet.")).toBeVisible();

  await page.getByRole("button", { name: "Tickets" }).click();
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();
});

test("Sync opens Confirm changes for a pending case", async ({ page }) => {
  await openApp(page, "pending-sync");
  await expect(page.getByRole("button", { name: "Push local changes to remote" })).toBeVisible();
  await page.getByRole("button", { name: "Push local changes to remote" }).click();
  await expect(page.getByRole("heading", { name: "Confirm changes" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "auth.gitoza.test › TC-1 TC-1" }),
  ).toBeVisible();
});

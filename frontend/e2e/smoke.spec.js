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

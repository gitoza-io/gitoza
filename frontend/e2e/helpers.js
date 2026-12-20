import { expect } from "@playwright/test";

/**
 * @param {import("@playwright/test").Page} page
 * @param {string} scenario
 */
export async function openApp(page, scenario) {
  await page.addInitScript((name) => {
    window.__GITOZA_E2E_SCENARIO__ = name;
  }, scenario);
  await page.goto("/");
  await expect(page.getByText("Checking terms of service...")).toHaveCount(0, {
    timeout: 15_000,
  });
}

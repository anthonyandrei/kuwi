import { expect } from "@playwright/test";

/** Open the built app on Home with Cash, Reserve, and a monthly Food limit. */
export async function seedDailyLedger(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const nav = (name) => page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Continue offline").click();
  await page.getByLabel("Preferred name", { exact: true }).fill("Sam");
  await button("Next").click();
  await button("Skip introduction").click();
  await button("Next").click();
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("1000");
  await button("Save my account").click();
  await nav("Wallet").click();
  await button("Add wallet").click();
  await page.getByLabel("Account name", { exact: true }).fill("Reserve");
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("200");
  await button("Save account").click();
  await expect(button("View account Reserve")).toContainText("₱200.00");
  await nav("Budgets").click();
  await button("Create budget").click();
  await button("Food").click();
  await page.getByLabel("Budget amount", { exact: true }).fill("500");
  await button("Save budget").click();
  await expect(page.getByText(/500\.00 remaining/)).toBeVisible();
  await nav("Home").click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
}

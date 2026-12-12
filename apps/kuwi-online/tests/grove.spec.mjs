import { expect, test } from "@playwright/test";

test("desktop keeps a draft while browsing and resets preview data on reload", async ({
  page,
}, testInfo) => {
  await page.goto("/preview");
  const amount = page.getByLabel("Amount or calculation");
  const account = page.locator(".sidebar .account-list").getByText("GCash").locator("..");
  await expect(account).toContainText("5,730.50");
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("desktop.png") });
  await amount.fill("125+80/2");
  await page.getByPlaceholder("Optional").fill("Market lunch");
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(amount).toHaveValue("125+80/2");
  await page.getByText("Save expense").click();
  await expect(account).toContainText("5,565.50");
  await expect(page.locator("summary").getByText("Market lunch")).toBeVisible();
  await page.locator("summary").getByText("Market lunch").click();
  await expect(page.locator("details[open] .details")).toContainText("GCash");
  await page.getByRole("button", { name: "Budgets" }).click();
  await expect(page.locator("progress")).toHaveCount(4);
  await page.reload();
  await expect(account).toContainText("5,730.50");
});

test("phone keypad saves to a chosen account and privacy masks totals", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/preview");
  await expect(page.locator(".landscape")).toContainText("40,362.50");
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("phone.png") });
  await page.getByLabel("Add expense").click();
  await page.getByLabel("Pay from").selectOption("Cash");
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("entry.png") });
  for (const name of ["5", "0"])
    await page.locator(".keys").getByRole("button", { name, exact: true }).click();
  await page.getByPlaceholder("Optional").fill("Jeepney");
  await page.getByText("Save expense").click();
  await expect(page.locator(".transaction").first()).toContainText("JeepneyCash");
  await expect(page.locator(".landscape")).toContainText("40,312.50");
  await page.getByLabel("Appearance").selectOption("dark");
  await expect(page.locator(".grove")).toHaveCSS("background-color", "rgb(16, 29, 23)");
  await page.getByLabel("Hide balances").click();
  await expect(page.locator(".landscape")).not.toContainText("40,312.50");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a provider logo stays with a custom account name", async ({ page }) => {
  await page.goto("/preview");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.getByPlaceholder("Search providers").fill("maya");
  const maya = page.getByRole("button", { name: "Maya", exact: true });
  await expect(maya.locator(".bank")).toHaveCSS("background-image", /maya.png/);
  await maya.click();
  await page.getByLabel("Account name").fill("Allowance");
  await page.getByRole("button", { name: "Save account" }).click();
  const row = page.locator(".workspace .account-list button").filter({ hasText: "Allowance" });
  await expect(row.locator(".bank")).toHaveAttribute("data-bank", "maya");
  await expect(row.locator(".bank")).toHaveCSS("background-image", /maya.png/);
});

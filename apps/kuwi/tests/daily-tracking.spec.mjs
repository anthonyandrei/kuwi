import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, expect, test, webkit } from "@playwright/test";
import { startServer } from "../scripts/serve.mjs";

const captureFolder = process.env.KUWI_DAILY_SCREENSHOTS;

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`daily tracking survives a full offline reopen at ${viewport.width}×${viewport.height}`, async ({ browserName }) => {
    const browser = browserName === "webkit" ? webkit : chromium;
    const profile = await mkdtemp(join(tmpdir(), "kuwi-daily-"));
    const server = startServer();
    await new Promise((done) => server.once("listening", done));
    const baseURL = `http://127.0.0.1:${server.address().port}`;
    const launch = () => browser.launchPersistentContext(profile, { baseURL, viewport, reducedMotion: "reduce" });
    let context;
    try {
      context = await launch();
      let page = context.pages()[0];
      page.setDefaultTimeout(12_000);
      const button = (name) => page.getByRole("button", { name, exact: true });
      const nav = (name) => page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name, exact: true });
      const capture = async (stage) => {
        if (!captureFolder) return;
        const folder = resolve(captureFolder);
        await mkdir(folder, { recursive: true });
        await page.screenshot({ path: join(folder, `${browserName}-${viewport.width}-${stage}.png`) });
      };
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
      await capture("home");

      const checkBudget = async (amount) => {
        await nav("Budgets").click();
        await expect(page.getByText(new RegExp(`${amount} remaining`))).toBeVisible();
      };
      const checkCash = async (amount) => {
        await nav("Wallet").click();
        await expect(button("View account Cash")).toContainText(`₱${amount}`);
      };
      const foodExpense = () => page.getByRole("button", { name: /Posted expense, Food,/ });
      await nav("Add transaction").click();
      await page.getByLabel("Expense amount", { exact: true }).fill("125.50");
      await button("Food").click();
      await capture("entry");
      await button("Save expense").click();
      await expect(page.getByRole("status").filter({ hasText: "Expense saved" })).toBeVisible();
      await capture("expense-saved");
      await checkCash("874.50");
      await checkBudget("374.50");

      await nav("Home").click();
      await button("All activity").click();
      await expect(foodExpense()).toHaveCount(1);
      await expect(foodExpense()).toContainText("₱125.50");
      await foodExpense().click();
      await expect(page).toHaveURL(/transactionId=/);
      const original = new URL(page.url()).searchParams.get("transactionId");
      expect(original).toBeTruthy();
      await button("Back to all activity").click();
      await capture("activity");
      await foodExpense().click();
      await button("Edit Food").click();
      await page.getByLabel("Transaction amount", { exact: true }).fill("150");
      await capture("correction");
      await button("Save changes").click();
      await expect(page.getByRole("status").filter({ hasText: "Transaction updated" })).toBeVisible();
      await capture("correction-saved");
      await button("Back to all activity").click();
      await expect(foodExpense()).toHaveCount(1);
      await expect(foodExpense()).toContainText("₱150.00");
      await checkCash("850.00");
      await checkBudget("350.00");

      await nav("Wallet").click();
      await capture("wallet");
      await button("View account Cash").click();
      await button("Transfer between accounts").click();
      await page.getByLabel("To account").selectOption({ label: "Reserve" });
      await page.getByLabel("Transfer amount").fill("100");
      await capture("transfer");
      await button("Save transfer").click();
      await expect(page.getByText("₱750.00", { exact: true })).toBeVisible();
      await capture("transfer-saved");
      await checkCash("750.00");
      await expect(button("View account Reserve")).toContainText("₱300.00");
      await checkBudget("350.00");
      await capture("budgets");

      await page.evaluate(() => navigator.serviceWorker.ready);
      await context.close();
      context = undefined;
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      context = await launch();
      await context.setOffline(true);
      page = context.pages()[0];
      await page.goto("/");
      await checkCash("750.00");
      await expect(button("View account Reserve")).toContainText("₱300.00");
      await checkBudget("350.00");
      await nav("Home").click();
      await button("All activity").click();
      await expect(foodExpense()).toHaveCount(1);
      await expect(foodExpense()).toContainText("₱150.00");
      await expect(page.getByRole("button", { name: /Transfer.*Cash.*Reserve/i })).toHaveCount(1);
      await capture("offline");
      await foodExpense().click();
      await expect(page).toHaveURL(/transactionId=/);
      expect(new URL(page.url()).searchParams.get("transactionId")).toBe(original);
    } finally {
      await context?.close();
      if (server.listening) {
        server.closeAllConnections();
        await new Promise((done) => server.close(done));
      }
      await rm(profile, { recursive: true, force: true });
    }
  });
}

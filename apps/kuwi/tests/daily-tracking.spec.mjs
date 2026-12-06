import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, expect, test, webkit } from "@playwright/test";
import { startServer } from "../scripts/serve.mjs";
import { seedDailyLedger } from "./fixtures/daily-ledger.mjs";

const captureFolder = process.env.KUWI_DAILY_SCREENSHOTS;

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`daily tracking survives a full offline reopen at ${viewport.width}×${viewport.height}`, async ({ browserName }) => {
    const browser = browserName === "webkit" ? webkit : chromium;
    const profile = await mkdtemp(join(tmpdir(), "kuwi-daily-"));
    const server = startServer();
    await new Promise((done) => server.once("listening", done));
    const baseURL = `http://kuwi-${randomUUID()}.localhost:${server.address().port}`;
    const phone = viewport.width === 390;
    const launch = () => browser.launchPersistentContext(profile, { baseURL, viewport, hasTouch: phone, reducedMotion: "reduce" });
    let context;
    try {
      context = await launch();
      let page = context.pages()[0];
      page.setDefaultTimeout(12_000);
      const button = (name) => page.getByRole("button", { name, exact: true });
      const nav = (name) => page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name, exact: true });
      const capture = async (stage, subject = page) => {
        if (!captureFolder || browserName !== "chromium") return;
        const folder = resolve(captureFolder);
        await mkdir(folder, { recursive: true });
        await subject.screenshot({ path: join(folder, `${browserName}-${viewport.width}-${stage}.png`) });
      };
      await seedDailyLedger(page);
      await capture("home");
      await capture("koala-home", page.getByTestId("home-mascot"));

      async function tabTo(target) {
        await expect(target).toBeVisible();
        for (let count = 0; count < 80; count += 1) {
          if (await target.evaluate((element) => document.activeElement === element)) return;
          await page.keyboard.press("Tab");
        }
        await expect(target).toBeFocused();
      }

      const activate = async (target) => {
        if (phone) await target.tap();
        else {
          await tabTo(target);
          await page.keyboard.press("Enter");
        }
      };
      const enter = async (label, value, saveLabel) => {
        const input = page.getByLabel(label, { exact: true });
        if (phone) {
          await input.tap();
          await input.fill(value);
          // A focused field with a keyboard-sized visual viewport must leave Save reachable.
          await page.setViewportSize({ ...viewport, height: 480 });
          await expect(input).toBeFocused();
          await expect(button(saveLabel)).toBeInViewport({ ratio: 1 });
          await button(saveLabel).tap({ trial: true });
          await page.setViewportSize(viewport);
        } else {
          await tabTo(input);
          await page.keyboard.press("ControlOrMeta+a");
          await page.keyboard.type(value, { delay: 20 });
        }
      };
      const replaceByTyping = async (label, value) => {
        const input = page.getByLabel(label, { exact: true });
        if (phone) {
          await input.tap();
          await expect(input).toBeFocused();
          await expect.poll(() => input.evaluate((element) => element.selectionStart === 0 && element.selectionEnd === element.value.length)).toBe(true);
          await page.keyboard.type(value, { delay: 20 });
          await expect(input).toHaveValue(value);
          await page.setViewportSize({ ...viewport, height: 480 });
          await expect(button("Save changes")).toBeInViewport({ ratio: 1 });
          await page.setViewportSize(viewport);
        } else {
          await tabTo(input);
          await input.fill(value);
        }
        await expect(input).toHaveValue(value);
      };

      const checkBudget = async (amount) => {
        await activate(nav("Budgets"));
        await expect(page.getByText(new RegExp(`${amount} remaining`))).toBeVisible();
      };
      const checkCash = async (amount) => {
        await activate(nav("Wallet"));
        await expect(button("View account Cash")).toContainText(`₱${amount}`);
      };
      await checkBudget("500.00");
      if (phone) {
        for (let count = 2; count <= 12; count += 1) {
          await activate(nav("Wallet"));
          await activate(button("Add wallet"));
          await page.getByLabel("Account name", { exact: true }).fill(`Spare ${count}`);
          await activate(button("Save account"));
          await expect(button(`View account Spare ${count}`)).toBeVisible();
        }
        await activate(nav("Home"));
      }
      await activate(nav("Activity"));
      const foodExpense = () => page.getByRole("button", { name: /Posted expense, Food,/ });
      await activate(nav("Add transaction"));
      await enter("Expense amount", "125.50", "Save expense");
      await activate(button("Date, Today"));
      const quickDate = page.getByLabel("Expense date", { exact: true });
      await quickDate.fill("");
      await expect(quickDate).toHaveValue("");
      await activate(button("Done"));
      await expect(button("Date, Choose date")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Add transaction", exact: true })).toBeVisible();
      await button("Save expense").click();
      await expect(page.getByRole("alert")).toHaveText("Choose a valid expense date.");
      await activate(button("Date, Choose date"));
      await activate(button("Today"));
      await expect(page.getByRole("alert")).toHaveCount(0);
      if (phone) {
        await activate(button("Wallet, Cash · PHP"));
        const walletOptions = page.getByTestId("quick-picker-options");
        const lastWallet = page.getByRole("button", { name: /Spare 12 · PHP/ });
        await expect(page.getByRole("heading", { name: "Choose wallet", exact: true })).toBeVisible();
        await expect(button("Done")).toBeInViewport({ ratio: 1 });
        await expect.poll(() => walletOptions.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
        await capture("wallet-picker");
        await lastWallet.scrollIntoViewIfNeeded();
        await expect(lastWallet).toBeInViewport();
        await expect(button("Done")).toBeInViewport({ ratio: 1 });
        await activate(button("Done"));
      }
      await activate(button("Category, Other"));
      await activate(button("Food"));
      await expect(page.getByRole("heading", { name: "Choose category", exact: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Choose date", exact: true })).toHaveCount(0);
      await capture("entry");
      if (phone) await activate(button("Save expense"));
      else await page.keyboard.press("ControlOrMeta+Enter");
      const expenseReceipt = page.getByRole("status").filter({ hasText: "Expense saved" });
      await expect(expenseReceipt).toHaveText("Expense saved.");
      await expect(expenseReceipt).toBeInViewport();
      await expect(page.getByRole("heading", { name: "All activity", exact: true })).toBeVisible();
      await expect(foodExpense()).toHaveCount(1);
      await capture("expense-saved");
      await checkCash("874.50");
      await checkBudget("374.50");

      await activate(nav("Home"));
      await expect(foodExpense()).toHaveCount(1);
      await capture("home-after-expense");
      await activate(nav("Activity"));
      await expect(foodExpense()).toHaveCount(1);
      await expect(foodExpense()).toContainText("₱125.50");
      const original = await foodExpense().getAttribute("id");
      expect(original).toBeTruthy();
      await capture("activity");
      if (phone) await activate(foodExpense());
      else await activate(button("Edit Food"));
      await replaceByTyping("Transaction amount", "150");
      await capture("correction");
      if (phone) await activate(button("Save changes"));
      else {
        await tabTo(button("Save changes"));
        await page.keyboard.press("Enter");
      }
      await expect(page.getByRole("status").filter({ hasText: "Transaction updated" })).toHaveText("Transaction updated.");
      await capture("correction-saved");
      await expect(foodExpense()).toHaveCount(1);
      await expect(foodExpense()).toHaveAttribute("id", original);
      await expect(foodExpense()).toContainText("₱150.00");
      await checkCash("850.00");
      await checkBudget("350.00");
      if (phone) {
        await activate(button("Edit Food budget"));
        await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
        const budgetAmount = page.getByLabel("Budget amount", { exact: true });
        await budgetAmount.tap();
        await page.setViewportSize({ ...viewport, height: 540 });
        await expect.poll(() => budgetAmount.evaluate((field) => {
          const scroll = document.getElementById("main-scroll");
          return Boolean(scroll && field.getBoundingClientRect().bottom <= scroll.getBoundingClientRect().bottom);
        })).toBe(true);
        await expect(button("Save budget")).toBeInViewport({ ratio: 1 });
        const amountBox = await budgetAmount.boundingBox();
        const saveBox = await button("Save budget").boundingBox();
        expect(amountBox).not.toBeNull();
        expect(saveBox).not.toBeNull();
        expect(amountBox.y + amountBox.height).toBeLessThanOrEqual(saveBox.y);
        await budgetAmount.fill("500");
        await expect(page.getByText(/above zero/)).toHaveCount(0);
        await expect(page.getByText("Eligible expenses in this category count toward this limit.")).toBeVisible();
        await activate(button("Save budget"));
        await expect(page.getByRole("heading", { name: "Budgets", exact: true })).toBeInViewport();
        await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
        await page.setViewportSize(viewport);
      }

      await activate(nav("Wallet"));
      await capture("wallet");
      const peek = page.getByTestId("wallet-koala-peek");
      const navPill = page.locator("#main-navigation-pill");
      const peekBox = await peek.boundingBox();
      const navBox = await navPill.boundingBox();
      expect(peekBox.y + peekBox.height).toBeLessThanOrEqual(navBox.y);
      await capture("koala-wallet", peek);
      if (phone) {
        await activate(nav("Add transaction"));
        await activate(button("Transfer"));
      } else await activate(button("Transfer between accounts"));
      await page.getByLabel("To account").selectOption({ label: "Reserve" });
      await expect(page.getByLabel("To account").locator("option:checked")).toHaveText("Reserve");
      await enter("Transfer amount", "100", "Save transfer");
      await capture("transfer");
      await activate(button("Save transfer"));
      const receipt = page.getByRole("status").filter({ hasText: "Transfer saved" });
      await expect(receipt).toHaveText("Transfer saved.");
      await capture("transfer-saved");
      await checkCash("750.00");
      await expect(button("View account Reserve")).toContainText("₱300.00");
      await checkBudget("350.00");
      await capture("budgets");
      await capture("koala-budgets", page.getByTestId("budgets-koala-peek"));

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
      await activate(nav("Activity"));
      await expect(foodExpense()).toHaveCount(1);
      await expect(foodExpense()).toHaveAttribute("id", original);
      await expect(foodExpense()).toContainText("₱150.00");
      await expect(page.getByRole("button", { name: /Transfer.*Cash.*Reserve/i })).toHaveCount(1);
      await capture("offline");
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

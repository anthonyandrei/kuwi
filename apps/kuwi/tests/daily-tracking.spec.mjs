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
          await expect.poll(() => input.evaluate((element) => element.selectionStart === 0 && element.selectionEnd === element.value.length)).toBe(true);
          await page.keyboard.type(value, { delay: 20 });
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
      await activate(nav("Home"));
      const foodExpense = () => page.getByRole("button", { name: /Posted expense, Food,/ });
      await activate(button("Log expense"));
      await enter("Expense amount", "125.50", "Save expense");
      await activate(button("Food"));
      await capture("entry");
      if (phone) await activate(button("Save expense"));
      else await page.keyboard.press("ControlOrMeta+Enter");
      const expenseReceipt = page.getByRole("status").filter({ hasText: "Expense saved" });
      await expect(expenseReceipt).toContainText("₱874.50");
      await expect(expenseReceipt).toBeInViewport();
      await expect(foodExpense()).toHaveCount(1);
      await capture("expense-saved");
      await checkCash("874.50");
      await checkBudget("374.50");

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
        await page.keyboard.press("Tab");
        await expect(button("Edit account, category, date or note")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(button("Save changes")).toBeFocused();
        await page.keyboard.press("Enter");
      }
      await expect(page.getByRole("status").filter({ hasText: "Transaction updated" })).toContainText("₱150.00 PHP in Cash");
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
        await expect(page.getByText("Eligible expenses in this category count toward this limit for each budget period.")).toBeVisible();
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
      await expect(page.getByLabel("To account").locator("option:checked")).toHaveText("Reserve");
      await enter("Transfer amount", "100", "Save transfer");
      await capture("transfer");
      await activate(button("Save transfer"));
      const receipt = page.getByRole("status").filter({ hasText: "Transfer saved" });
      await expect(receipt).toContainText("₱100.00 PHP from Cash to Reserve. No fee.");
      await expect(receipt).toContainText("₱750.00");
      await expect(receipt).toContainText("₱300.00");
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

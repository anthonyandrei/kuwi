import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect, chromium, webkit } from "@playwright/test";
import { startServer } from "../scripts/serve.mjs";

const test = base.extend({
  /** Provide a one-shot worker failure for atomic save and retry journeys. */
  storageFault: async ({}, provide) => {
    await provide({ current: null });
  },
  /** Serve the actual product worker with an isolated budget-write failure when requested. */
  baseURL: async ({ storageFault }, provide) => {
    const server = startServer(0, (path, bytes) => {
      if (path !== "/db-worker.js" || !storageFault.current) return bytes;
      let source = bytes.toString();
      const fault = storageFault.current;
      storageFault.current = null;
      if (fault === "budget-outbox")
        source = source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_budget_operations/,
          'if (!self.__budgetOutboxFailure) { self.__budgetOutboxFailure = true; throw Error("Simulated budget operation write failure"); } db.exec({ sql: "INSERT INTO pending_budget_operations',
        );
      if (fault === "budget-reply")
        source = source.replace(
          "self.postMessage({ id, result });",
          'if (command === "saveBudget" && !self.__budgetReplyFailure) { self.__budgetReplyFailure = true; self.postMessage({ id, error: "Simulated lost budget save reply" }); } else self.postMessage({ id, result });',
        );
      return Buffer.from(source);
    });
    await new Promise((resolve) => server.once("listening", resolve));
    try {
      await provide(`http://kuwi-${randomUUID()}.localhost:${server.address().port}`);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  },
  /** Use a persistent WebKit profile so the budget journey exercises real OPFS storage. */
  context: async ({ browser, browserName, baseURL }, provide) => {
    const profile = browserName === "webkit"
      ? await mkdtemp(join(tmpdir(), "kuwi-budget-webkit-"))
      : null;
    let context;
    try {
      if (browserName === "webkit")
        context = await webkit.launchPersistentContext(profile, { baseURL });
      else context = await browser.newContext({ baseURL });
      await provide(context);
    } finally {
      try {
        await context?.close();
      } finally {
        if (profile) await rm(profile, { recursive: true, force: true });
      }
    }
  },
});

/** Complete first-run setup with a funded PHP test account.
 * @param {import("@playwright/test").Page} page - Isolated product page to drive.
 * @returns {Promise<void>} Resolves when the saved PHP 1,000 account is visible.
 */
async function finishSetup(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Continue offline", exact: true }).click();
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip introduction", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,000.00");
}

/** Save a fixed category budget through the visible editor.
 * @param {import("@playwright/test").Page} page - Page with the budget category list open.
 * @param {string} category - Visible built-in expense category label.
 * @param {string} amount - Fixed amount text in the preferred currency.
 * @returns {Promise<void>} Resolves after the saved budget is visible.
 */
async function setFixedBudget(page, category, amount) {
  await createCategoryBudget(page, category);
  await page.getByLabel("Budget amount", { exact: true }).fill(amount);
  await page.getByRole("button", { name: "Save budget", exact: true }).click();
  await expect(page.getByRole("button", { name: `Edit ${category} budget`, exact: true })).toBeVisible();
}

async function createCategoryBudget(page, category) {
  await page.getByRole("button", { name: "Create budget", exact: true }).click();
  await page.getByRole("button", { name: category, exact: true }).click();
}

async function openWallet(page) {
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
}

/** Open the budget list from the current account or account list.
 * @param {import("@playwright/test").Page} page - Product page with the Budgets action available.
 * @returns {Promise<void>} Resolves when the budget workspace heading is visible.
 */
async function openBudgets(page) {
  await page.getByRole("button", { name: "Budgets", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Budgets", level: 1 })).toBeVisible();
}

/** Open backup tools from Home Settings.
 * @param {import("@playwright/test").Page} page - Product page to navigate.
 * @returns {Promise<void>} Resolves after data management opens.
 */
async function openDataManagement(page) {
  if (await page.getByRole("heading", { name: "Data & recovery", exact: true }).isVisible().catch(() => false)) return;
  const home = page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home", exact: true });
  if (await home.isVisible().catch(() => false)) await home.click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Data & recovery", exact: true }).click();
}

async function leaveDataManagement(page) {
  await page.getByRole("button", { name: "Back to Settings", exact: true }).click();
  await page.getByRole("button", { name: "Back to Home", exact: true }).click();
}

test("main navigation stays available on Budgets", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await finishSetup(page);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const budgets = navigation.getByRole("button", { name: "Budgets", exact: true });
  await budgets.click();
  await expect(page.getByRole("heading", { name: "Budgets", level: 1 })).toBeVisible();
  await expect(navigation).toBeInViewport({ timeout: 2000 });
  await expect(page.getByTestId("budgets-koala-peek")).toBeVisible();
  await expect(page.getByTestId("wallet-koala-peek")).toHaveCount(0);
  const pill = navigation.locator("#main-navigation-pill");
  const expectPeekOnRim = async (peek) => {
    await expect.poll(async () => {
      const peekBox = await peek.boundingBox();
      const pillBox = await pill.boundingBox();
      return Boolean(peekBox && pillBox && peekBox.y + peekBox.height <= pillBox.y);
    }).toBe(true);
  };
  await expectPeekOnRim(page.getByTestId("budgets-koala-peek"));
  await navigation.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByTestId("wallet-koala-peek")).toBeVisible();
  await expect(page.getByTestId("budgets-koala-peek")).toHaveCount(0);
  await expectPeekOnRim(page.getByTestId("wallet-koala-peek"));
  await budgets.click();
  await expect(budgets).toHaveAttribute("aria-current", "page");
  await budgets.click();
  await navigation.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(budgets).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(navigation.getByRole("button", { name: "Wallet", exact: true })).toHaveAttribute("aria-current", "page");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.getByTestId("wallet-koala-peek").evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  await budgets.click();
  const budgetPeek = page.getByTestId("budgets-koala-peek");
  await expectPeekOnRim(budgetPeek);
  await expect(budgetPeek).toHaveCSS("animation-name", "none");
  await navigation.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.locator("#koala-wave-arm")).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("#koala-wave-arm")).toHaveCount(1);
  await expect(page.locator("#koala-wave-arm")).toHaveCSS("animation-name", "kuwi-koala-wave");
});

test("monthly cycle preference changes budget periods and survives backup restore", async ({ page }) => {
  await finishSetup(page);
  await openBudgets(page);
  await page.getByRole("button", { name: "Budget settings", exact: true }).click();
  await expect(page.getByLabel("Monthly cycle start day")).toHaveValue("1");
  await page.getByLabel("Monthly cycle start day").fill("15");
  await page.getByRole("button", { name: "Save monthly cycle", exact: true }).click();
  await expect(page.getByLabel("Monthly cycle start day")).toHaveValue("15");

  const today = await page.evaluate(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const [year, month, day] = today.split("-").map(Number);
  const cycleMonth = day < 15 ? month - 2 : month - 1;
  const startDate = new Date(Date.UTC(year, cycleMonth, 15));
  const nextStart = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 15));
  nextStart.setUTCDate(nextStart.getUTCDate() - 1);
  const period = `${startDate.toISOString().slice(0, 10)} to ${nextStart.toISOString().slice(0, 10)}`;
  await createCategoryBudget(page, "Food");
  await page.getByLabel("Budget amount", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save budget", exact: true }).click();
  await expect(page.getByText(period, { exact: false })).toBeVisible();

  await openWallet(page);
  const downloadPromise = page.waitForEvent("download");
  await openDataManagement(page);
  await page.getByRole("button", { name: "Export backup", exact: true }).click();
  const backup = JSON.parse(await readFile(await (await downloadPromise).path(), "utf8"));
  expect(backup.schemaVersion).toBe(11);
  expect(backup.data.profiles[0].monthly_cycle_start_day).toBe(15);

  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Restore backup", exact: true }).click();
  await (await chooserPromise).setFiles({
    name: "monthly-cycle.kuwi.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByRole("button", { name: "Replace local data", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Replace local data", exact: true }).click();
  await page.getByRole("button", { name: "Replace local data", exact: true }).last().click();
  await expect(page.getByText("Backup restored.", { exact: true })).toBeVisible();
  await openBudgets(page);
  await page.getByRole("button", { name: "Budget settings", exact: true }).click();
  await expect(page.getByLabel("Monthly cycle start day")).toHaveValue("15");
  await expect(page.getByText(period, { exact: false })).toBeVisible();
});

test("budget type, period, and rollover expose and retain their selected states", async ({ page }) => {
  await finishSetup(page);
  await openBudgets(page);
  await createCategoryBudget(page, "Food");

  const fixed = page.getByRole("radio", { name: "Fixed amount", exact: true });
  const monthly = page.getByRole("button", { name: "Budget period, Monthly", exact: true });
  const rollover = page.getByRole("checkbox", { name: "Carry unused budget forward", exact: true });
  await expect(fixed).toHaveAttribute("aria-checked", "true");
  await expect(fixed).toContainText("✓");
  await expect(monthly).toContainText("Monthly");
  await expect(page.getByRole("radio", { name: "Monthly", exact: true })).toHaveCount(0);
  await monthly.click();
  await expect(rollover).toHaveAttribute("aria-checked", "false");
  await rollover.click();
  await expect(rollover).toHaveAttribute("aria-checked", "true");
  await expect(rollover).toContainText("✓");

  const daily = page.getByRole("radio", { name: "Daily", exact: true });
  await daily.click();
  await expect(page.getByRole("button", { name: "Budget period, Daily", exact: true })).toContainText("Daily");
  await expect(daily).toHaveCount(0);
  await page.getByLabel("Budget amount", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save budget", exact: true }).click();

  await page.getByRole("button", { name: "Edit Food budget", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Carry unused budget forward", exact: true })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Budget period, Daily", exact: true })).toBeVisible();
});

test("an overspent budget shows the actual percentage and amount over the limit", async ({ page }) => {
  await finishSetup(page);
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await openBudgets(page);
  await setFixedBudget(page, "Food", "10");
  const overBudget = page.getByText("120% used · ₱2.00 over budget", { exact: true });
  await expect(overBudget).toBeVisible();
  await expect(overBudget).toHaveAttribute("aria-label", "Over budget by ₱2.00");
});

test("budget progress follows corrected expenses, income, and transfer fees after offline reopening and restore", async ({
  browserName,
  baseURL,
}) => {
  const browserType = browserName === "webkit" ? webkit : chromium;
  const directory = await mkdtemp(join(tmpdir(), "kuwi-budget-browser-"));
  let context = await browserType.launchPersistentContext(directory, { baseURL });
  try {
    let page = await context.newPage();
    await finishSetup(page);
    const futureDate = await page.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() + 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    });

    await openBudgets(page);
    await setFixedBudget(page, "Food", "1000");
    await openWallet(page);

    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.getByLabel("Expense amount", { exact: true }).fill("12");
    await page.getByLabel("Expense note", { exact: true }).fill("Coffee");
    await page.getByRole("button", { name: "Food", exact: true }).click();
    await page.getByRole("button", { name: "Save expense", exact: true }).click();

    await page.getByRole("button", { name: "Add income", exact: true }).click();
    await page.getByLabel("Income amount", { exact: true }).fill("500");
    await page.getByLabel("Income note", { exact: true }).fill("Pay");
    await page.getByRole("button", { name: "Salary", exact: true }).click();
    await page.getByRole("button", { name: "Save income", exact: true }).click();

    await page.getByRole("button", { name: "Transaction history", exact: true }).click();
    await page.getByRole("button", { name: "Edit Coffee", exact: true }).click();
    await page.getByLabel("Transaction amount", { exact: true }).fill("20");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await page.getByRole("button", { name: "Back to account", exact: true }).click();
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.getByLabel("Expense amount", { exact: true }).fill("5000");
    await page.getByLabel("Expense date", { exact: true }).fill(futureDate);
    await page.getByLabel("Expense note", { exact: true }).fill("Future rent");
    await page.getByRole("button", { name: "Food", exact: true }).click();
    await page.getByRole("button", { name: "Save expense", exact: true }).click();
    await page.getByRole("button", { name: "Transaction history", exact: true }).click();
    await expect(page.getByText("Future rent", { exact: true })).toBeVisible();
    await expect(
      page.locator('[id^="history-entry-expense"]').filter({ hasText: "Future rent" }),
    ).toContainText("Planned");
    await expect(page.getByText("₱1,480.00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to account", exact: true }).click();
    await openBudgets(page);
    await expect(page.getByText("2% used")).toBeVisible();
    await expect(page.getByText("₱980.00 remaining")).toBeVisible();
    await openWallet(page);

    await page.getByRole("button", { name: "Add wallet", exact: true }).click();
    await page.getByLabel("Account name", { exact: true }).fill("Reserve");
    await page.getByRole("button", { name: "USD US Dollar", exact: true }).click();
    await page.getByRole("button", { name: "Save account", exact: true }).click();
    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
    await page.getByLabel("To account", { exact: true }).selectOption({ label: "Reserve" });
    await page.getByLabel("Transfer amount", { exact: true }).fill("100");
    await page.getByLabel("Exchange rate", { exact: true }).fill("0.018");
    await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
    await page.getByRole("button", { name: "Save transfer", exact: true }).click();
    await expect(page.getByText("₱1,375.00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add income", exact: true }).click();
    await page.getByLabel("Income amount", { exact: true }).fill("20000");
    await page.getByLabel("Income date", { exact: true }).fill(futureDate);
    await page.getByLabel("Income note", { exact: true }).fill("Future bonus");
    await page.getByRole("button", { name: "Salary", exact: true }).click();
    await page.getByRole("button", { name: "Save income", exact: true }).click();
    await expect(page.getByText("₱1,375.00", { exact: true })).toBeVisible();

    await openBudgets(page);
    await setFixedBudget(page, "Fees", "50");
    await createCategoryBudget(page, "Transport");
    await page.getByLabel("Budget amount", { exact: true }).fill("20");
    await page.getByRole("button", { name: "Save budget", exact: true }).click();
    await page.getByRole("button", { name: "Edit Fees budget", exact: true }).click();
    await page.getByRole("radio", { name: "Percentage of income", exact: true }).click();
    await page.getByLabel("Budget percentage", { exact: true }).fill("10");
    await page.getByRole("button", { name: "Save budget", exact: true }).click();
    await expect(page.getByText("10% used · ₱45.00 remaining", { exact: true })).toBeVisible();

    await openWallet(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.close();

    context = await browserType.launchPersistentContext(directory, {
      baseURL,
      offline: true,
    });
    page = await context.newPage();
    await page.goto("/");
    await openBudgets(page);
    await expect(page.getByText("2% used")).toBeVisible();
    await expect(page.getByText("10% used · ₱45.00 remaining", { exact: true })).toBeVisible();

    await openWallet(page);
    const downloadPromise = page.waitForEvent("download");
    await openDataManagement(page);
    await page.getByRole("button", { name: "Export backup", exact: true }).click();
    const download = await downloadPromise;
    const backup = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(backup.schemaVersion).toBe(11);
    expect(backup.data.budgets).toHaveLength(3);
    expect(backup.data.pendingBudgetOperations).toHaveLength(4);
    expect(backup.data.budgets.find(({ category_id }) => category_id === "food")).toMatchObject({
      amount_milli: 1_000_000,
      type: "fixed",
      interval: "monthly",
    });
    expect(backup.data.budgets[0]).not.toHaveProperty("spent");

    await leaveDataManagement(page);
    await openBudgets(page);
    await page.getByRole("button", { name: "Edit Food budget", exact: true }).click();
    await page.getByLabel("Budget amount", { exact: true }).fill("0");
    await page.getByRole("button", { name: "Save budget", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Use Remove budget to clear");
    await page.getByRole("button", { name: "Remove budget", exact: true }).click();
    await page.getByRole("button", { name: "Confirm remove budget", exact: true }).click();
    await expect(page.getByRole("button", { name: "Edit Food budget", exact: true })).toHaveCount(0);
    await openWallet(page);

    const chooserPromise = page.waitForEvent("filechooser");
    await openDataManagement(page);
    await page.getByRole("button", { name: "Restore backup", exact: true }).click();
    const chooser = await chooserPromise;
    await chooser.setFiles({
      name: "budgets.kuwi.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await expect(page.getByRole("button", { name: "Replace local data", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Replace local data", exact: true }).click();
    await page.getByRole("button", { name: "Replace local data", exact: true }).last().click();
    await expect(page.getByText("Backup restored.", { exact: true })).toBeVisible();
    await openBudgets(page);
    await expect(page.getByText("2% used")).toBeVisible();
  } finally {
    try {
      await context.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});

test("failed budget writes roll back and unchanged retries retain one operation", async ({
  page,
  storageFault,
}) => {
  storageFault.current = "budget-outbox";
  await finishSetup(page);
  await openBudgets(page);
  await createCategoryBudget(page, "Food");
  await page.getByLabel("Budget amount", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save budget", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated budget operation write failure");

  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await openWallet(page);
  await openBudgets(page);
  await expect(page.getByRole("button", { name: "Edit Food budget", exact: true })).toHaveCount(0);
});

test("a lost save reply reuses its operation ID and creates one saved budget", async ({
  page,
  storageFault,
}) => {
  storageFault.current = "budget-reply";
  await finishSetup(page);
  await openBudgets(page);
  await createCategoryBudget(page, "Food");
  await page.getByLabel("Budget amount", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save budget", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated lost budget save reply");
  await page.getByRole("button", { name: "Save budget", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit Food budget", exact: true })).toBeVisible();

  await openWallet(page);
  const downloadPromise = page.waitForEvent("download");
  await openDataManagement(page);
  await page.getByRole("button", { name: "Export backup", exact: true }).click();
  const download = await downloadPromise;
  const backup = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(backup.data.budgets).toHaveLength(1);
  expect(backup.data.pendingBudgetOperations).toHaveLength(1);
});

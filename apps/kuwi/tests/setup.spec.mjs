import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test as base, expect, webkit, chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
const productionWorker = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
const previousProductionWorker = productionWorker.replace(
  /^const CACHE="[^"]+", FILES=(\[[^;]+\]);/,
  (_, sourceFiles) => {
    const files = JSON.parse(sourceFiles);
    return `const CACHE="kuwi-shell-before-font-removal", FILES=${JSON.stringify([...files, "/fonts/Inter-variable.ttf", "/fonts/Figtree-variable.ttf"])};`;
  },
);
const test = base.extend({
  /** Provide mutable fault controls isolated to this journey. */
  storageFault: async ({}, provide) => {
    await provide({ current: null, disableCache: false, previousWorker: false });
  },
  /** Provide an independent origin with worker fault injection; close its server afterward. */
  baseURL: async ({ storageFault }, provide) => {
    const server = startServer(0, (path, bytes) => {
      if (path === "/sw.js" && storageFault.previousWorker) return Buffer.from(previousProductionWorker);
      if (path === "/sw.js" && storageFault.disableCache) return "";
      if (path !== "/db-worker.js" || !storageFault.current) return bytes;
      const source = bytes.toString();
      if (storageFault.current === "quota") {
        storageFault.current = null;
        return source.replace(
          'const sqlite = await sqlite3InitModule({',
          'throw new DOMException("Storage quota exceeded. Free space and retry.", "QuotaExceededError"); const sqlite = await sqlite3InitModule({',
        );
      }
      if (storageFault.current === "write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO accounts VALUES\([^)]+debit[^)]*\)"/,
          "throw Error(\"Simulated write failure\"); db.exec({sql: \"INSERT INTO accounts VALUES(?,?, 'debit', ?, NULL, ?)\"",
        );
      if (storageFault.current === "expense-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO expenses/,
          'if(!globalThis.__expenseWriteFailed){globalThis.__expenseWriteFailed=true;throw Error("Simulated expense write failure");} db.exec({sql: "INSERT INTO expenses',
        );
      if (storageFault.current === "expense-outbox-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_sync_operations/,
          'if(!globalThis.__outboxWriteFailed){globalThis.__outboxWriteFailed=true;throw Error("Simulated pending operation write failure");} db.exec({sql: "INSERT INTO pending_sync_operations',
        );
      if (storageFault.current === "expense-interrupt")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_sync_operations/,
          'while(true) {} db.exec({sql: "INSERT INTO pending_sync_operations',
        );
      if (storageFault.current === "expense-reply")
        return source.replace(
          "self.postMessage({ id, result });",
          "if (command !== 'createExpense') self.postMessage({ id, result });",
        );
      if (storageFault.current === "income-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO incomes/,
          'if(!globalThis.__incomeWriteFailed){globalThis.__incomeWriteFailed=true;throw Error("Simulated income write failure");} db.exec({sql: "INSERT INTO incomes',
        );
      if (storageFault.current === "income-outbox-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_income_sync_operations/,
          'if(!globalThis.__incomeOutboxFailed){globalThis.__incomeOutboxFailed=true;throw Error("Simulated income pending operation failure");} db.exec({sql: "INSERT INTO pending_income_sync_operations',
        );
      if (storageFault.current === "income-interrupt")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_income_sync_operations/,
          'while(true) {} db.exec({sql: "INSERT INTO pending_income_sync_operations',
        );
      if (storageFault.current === "income-reply")
        return source.replace(
          "self.postMessage({ id, result });",
          "if (command !== 'createIncome') self.postMessage({ id, result });",
        );
      if (storageFault.current === "transfer-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO transfers/,
          'if(!globalThis.__transferWriteFailed){globalThis.__transferWriteFailed=true;throw Error("Simulated transfer write failure");} db.exec({sql: "INSERT INTO transfers',
        );
      if (storageFault.current === "transfer-fee-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO expenses\(id,account_id,category_id,amount_minor,date,note,created_at,transfer_id\)/,
          'if(!globalThis.__transferFeeWriteFailed){globalThis.__transferFeeWriteFailed=true;throw Error("Simulated transfer fee write failure");} db.exec({sql: "INSERT INTO expenses(id,account_id,category_id,amount_minor,date,note,created_at,transfer_id)',
        );
      if (storageFault.current === "transfer-fee-outbox-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_sync_operations\(operation_id\) VALUES\(\?\)", bind: \[feeId\] \}\);/,
          'if(!globalThis.__transferFeeOutboxFailed){globalThis.__transferFeeOutboxFailed=true;throw Error("Simulated transfer fee pending operation failure");} db.exec({sql: "INSERT INTO pending_sync_operations(operation_id) VALUES(?)", bind: [feeId]});',
        );
      if (storageFault.current === "transfer-outbox-write")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_transfer_operations/,
          'if(!globalThis.__transferOutboxFailed){globalThis.__transferOutboxFailed=true;throw Error("Simulated transfer operation failure");} db.exec({sql: "INSERT INTO pending_transfer_operations',
        );
      if (storageFault.current === "transfer-interrupt")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO pending_transfer_operations/,
          'while(true) {} db.exec({sql: "INSERT INTO pending_transfer_operations',
        );
      if (storageFault.current === "transfer-reply")
        return source.replace(
          "self.postMessage({ id, result });",
          "if (command !== 'createTransfer') self.postMessage({ id, result });",
        );
      if (storageFault.current === "interrupt")
        return source.replace(
          /db\.exec\(\{\s*sql: "INSERT INTO accounts VALUES\([^)]+debit[^)]*\)"/,
          "while(true) {} db.exec({sql: \"INSERT INTO accounts VALUES(?,?, 'debit', ?, NULL, ?)\"",
        );
      if (storageFault.current === "reply") {
        storageFault.current = null;
        return source.replace(
          /self\.postMessage\(\{\s*id,\s*result\s*\}\);/,
          "if(command!=='complete') self.postMessage({id,result});",
        );
      }
      if (storageFault.current === "downgrade-v2")
        return source.replace(
          'else throw Error("Unknown database operation.");',
          'else if (command === "testDowngradeV2") { transaction(() => db.exec("DROP TABLE removed_transfers; DROP TABLE pending_budget_operations; DROP TABLE budgets; DROP TABLE pending_transaction_operations; DROP TABLE pending_transfer_operations; DROP TABLE pending_income_sync_operations; DROP TABLE pending_sync_operations; DROP TABLE expenses; DROP TABLE transfers; DROP TABLE incomes; DROP TABLE income_categories; DROP TABLE categories; PRAGMA user_version=2;")); result = true; } else throw Error("Unknown database operation.");',
        );
      if (storageFault.current === "downgrade-v3")
        return source.replace(
          'else throw Error("Unknown database operation.");',
          'else if (command === "testDowngradeV3") { transaction(() => db.exec("DROP TABLE removed_transfers; DROP TABLE pending_budget_operations; DROP TABLE budgets; DROP TABLE pending_transaction_operations; DROP TABLE pending_transfer_operations; DROP TABLE pending_income_sync_operations; DROP TABLE incomes; DROP TABLE income_categories; DROP INDEX expenses_one_fee_per_transfer; ALTER TABLE expenses DROP COLUMN transfer_id; DROP TABLE transfers; PRAGMA user_version=3;")); result = true; } else throw Error("Unknown database operation.");',
        );
      if (storageFault.current === "account-rename")
        return source.replace(
          'else throw Error("Unknown database operation.");',
          'else if (command === "testRenameAccount") { transaction(() => db.exec({ sql: "UPDATE accounts SET name=? WHERE id=(SELECT first_account_id FROM setup WHERE id=1)", bind: [args.name] })); result = true; } else throw Error("Unknown database operation.");',
        );
      if (storageFault.current === "migration")
        return source.replace(
          "function migrateExpenses() {",
          'function migrateExpenses() { if (!globalThis.__migrationFailed) { globalThis.__migrationFailed = true; transaction(() => { db.exec("CREATE TABLE migration_trial(id INTEGER PRIMARY KEY)"); throw Error("Simulated migration failure"); }); }',
        );
      if (storageFault.current === "transactions-migration")
        return source.replace(
          "function migrateIncomes() {",
          'function migrateIncomes() { if (!globalThis.__incomeMigrationFailed) { globalThis.__incomeMigrationFailed = true; transaction(() => { db.exec("CREATE TABLE income_migration_trial(id INTEGER PRIMARY KEY)"); throw Error("Simulated version 4 migration failure"); }); }',
        );
      throw Error("Unknown test fault");
    });
    await new Promise((resolve) => server.once("listening", resolve));
    try {
      // WebKit shares OPFS by origin across persistent profiles and test runs.
      const host = `kuwi-${randomUUID()}.localhost`;
      await provide(`http://${host}:${server.address().port}`);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  },
  /** Give each journey isolated storage; WebKit needs a persistent profile for OPFS. */
  context: async ({ browser, browserName, baseURL }, provide) => {
    const profile = browserName === "webkit"
      ? await mkdtemp(join(tmpdir(), "kuwi-webkit-"))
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

test("a quota failure stays visible and reopening keeps the saved account", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  storageFault.current = "quota";
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Storage quota exceeded");

  await page.getByRole("button", { name: "Retry opening", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,000.00");
});
/**
 * Enter first-run setup or report the local-storage startup screen.
 * @param {import("@playwright/test").Page} page - Browser page after navigation.
 * @returns {Promise<void>} Resolves after the first-run button is clicked.
 * @throws {Error} If local storage fails to open or startup never reaches a usable screen.
 */
async function continueOffline(page) {
  const startButton = page.getByRole("button", {
    name: "Continue offline",
    exact: true,
  });
  const retryButton = page.getByRole("button", {
    name: "Retry opening",
    exact: true,
  });
  try {
    await expect(startButton.or(retryButton)).toBeVisible();
  } catch (error) {
    const screen = await page.locator("body").innerText().catch(() => "");
    throw new Error(
      `App startup did not reach first-run setup at ${page.url()}. Screen: ${screen || "empty"}. ${error.message}`,
    );
  }
  if (await retryButton.isVisible()) {
    throw new Error(
      `Local storage failed to open. Screen: ${await page.locator("body").innerText()}`,
    );
  }
  await startButton.click();
}

/**
 * Follow visible setup to the account form.
 * @param {import("@playwright/test").Page} page Browser page to drive.
 * @param {boolean} [navigate=true] Open the app first; false continues after startup retry.
 */
async function setup(page, navigate = true) {
  if (navigate) await page.goto("/");
  await continueOffline(page);
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page
    .getByRole("button", { name: "Skip introduction", exact: true })
    .click();
  await expect(
    page.getByText("Philippine Peso (PHP)", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Account name", { exact: true })).toHaveValue(
    "Cash",
  );
  await expect(
    page.getByLabel("Opening balance (PHP)", { exact: true }),
  ).toHaveValue("0");
}
test("setup persists offline and hands ownership to another tab", async ({
  page,
  context,
}) => {
  await setup(page);
  await page
    .getByLabel("Opening balance (PHP)", { exact: true })
    .fill("1234.56");
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("alert")).toContainText("Kuwi is open in another tab");
  await page.close();
  await second
    .getByRole("button", { name: "Retry opening", exact: true })
    .click();
  await expect(second.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await second.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(second.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
  await second.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.close();
  await second.close();
  await context.setOffline(true);
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(
    reopened.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  await reopened.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(reopened.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
});
test("reject invalid decimal input without completing setup", async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("1.234");
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("two decimal places");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Continue offline", exact: true }),
  ).toBeVisible();
});
test("preferred currency is used by the first account", async ({ page }) => {
  await page.goto("/");
  await continueOffline(page);
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page
    .getByRole("button", { name: "Skip introduction", exact: true })
    .click();
  await page
    .getByRole("button", { name: "USD US Dollar", exact: true })
    .click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Opening balance (USD)", { exact: true }).fill("25.00");
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("$25.00");
});

test("failed setup writes roll back and retry saves one account", async ({
  page,
  storageFault,
}) => {
  storageFault.current = "write";
  storageFault.disableCache = true;
  await setup(page);
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Simulated write failure",
  );
  storageFault.current = null;
  await page.reload();
  storageFault.disableCache = true;
  await setup(page);
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("lost save reply exposes retry and returns the committed setup", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "reply";
  await setup(page);
  await page
    .getByLabel("Opening balance (PHP)", { exact: true })
    .fill("1234.56");
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Save confirmation timed out",
  );
  storageFault.current = null;
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Wallet", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
});

test("setup retry rejects the same operation ID with different details", async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("25");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱25.00");
  const wallet = await releaseAppForWorker(page);

  const response = await page.evaluate(() => new Promise((resolve) => {
    const worker = new Worker("/db-worker.js", { type: "module" });
    let commandResult;
    worker.onmessage = ({ data }) => {
      if (data.id === 1) {
        commandResult = data;
        worker.postMessage({ id: 2, command: "close" });
      } else if (data.id === 2) {
        worker.terminate();
        resolve(commandResult);
      }
    };
    worker.postMessage({
      id: 1,
      command: "complete",
      args: {
        name: "Different name",
        account: "Cash",
        currency: "PHP",
        amountMinor: 2500,
        operationId: "setup:first",
      },
    });
  }));

  expect(response.error).toContain("already used for different account details");
  await page.goto(wallet);
  await expect(page.getByRole("heading", { name: "Wallet", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱25.00");
});

test("saved setup reopens offline after full browser closure", async ({
  browserName,
  baseURL,
}) => {
  const browserType = browserName === "webkit" ? webkit : chromium;
  const directory = await mkdtemp(join(tmpdir(), "kuwi-setup-browser-"));
  let context = await browserType.launchPersistentContext(directory, {
    baseURL,
  });
  try {
    let page = await context.newPage();
    await setup(page);
    await page
      .getByLabel("Opening balance (PHP)", { exact: true })
      .fill("1234.56");
    await page
      .getByRole("button", { name: "Save my account", exact: true })
      .click();
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
    await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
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
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
    await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
  } finally {
    try {
      await context.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});

/** Run a test-only database command while retaining the real worker and OPFS database. */
async function runWorkerCommand(page, command, args = {}) {
  return page.evaluate(
    async ({ command, args }) => {
      const worker = new Worker("/db-worker.js", { type: "module" });
      const send = (id, name, payload = {}) =>
        new Promise((resolve, reject) => {
          const onMessage = (event) => {
            const { data } = event;
            if (data.id !== id) return;
            worker.removeEventListener("message", onMessage);
            if (data.error) reject(Error(data.error));
            else resolve(data.result);
          };
          worker.addEventListener("message", onMessage);
          worker.postMessage({ id, command: name, args: payload });
        });
      try {
        const result = await send(1, command, args);
        await send(2, "close");
        return result;
      } finally {
        worker.terminate();
      }
    },
    { command, args },
  );
}

/** Run a batch of database commands through one real worker and OPFS session. */
async function runWorkerCommands(page, commands) {
  return page.evaluate(async (commands) => {
    const worker = new Worker("/db-worker.js", { type: "module" });
    let nextId = 0;
    const send = (command, args = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      const onMessage = ({ data }) => {
        if (data.id !== id) return;
        worker.removeEventListener("message", onMessage);
        if (data.error) reject(Error(data.error));
        else resolve(data.result);
      };
      worker.addEventListener("message", onMessage);
      worker.postMessage({ id, command, args });
    });
    try {
      const results = [];
      for (const { command, args } of commands) results.push(await send(command, args));
      await send("close");
      return results;
    } finally {
      worker.terminate();
    }
  }, commands);
}

test("failed version-three migration preserves a version-two account and can reopen", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "downgrade-v2";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  const wallet = await releaseAppForWorker(page);
  await runWorkerCommand(page, "testDowngradeV2");
  storageFault.current = "migration";
  await page.goto(wallet);
  await expect(page.getByRole("alert")).toContainText(
    "Simulated migration failure",
  );
  storageFault.current = null;
  await page.reload();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,000.00");
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("1");
  await page.getByLabel("Expense note", { exact: true }).fill("Migrated data");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱999.00", { exact: true }).first()).toBeVisible();
});

test("failed version 4 migration preserves populated version-three history", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Coffee");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱990.00", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  const wallet = await releaseAppForWorker(page);
  storageFault.current = "downgrade-v3";
  await runWorkerCommand(page, "testDowngradeV3");
  storageFault.current = "transactions-migration";
  await page.goto(wallet);
  await expect(page.getByRole("alert")).toContainText(
    "Simulated version 4 migration failure",
  );

  storageFault.current = null;
  await page.reload();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱990.00");
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Coffee", { exact: true })).toBeVisible();
  await expect(page.getByText(/Food · .* · Cash/)).toBeVisible();
});

test("renaming an account leaves linked expense history and balance intact", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "account-rename";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Coffee");
  const foodCategory = page.getByRole("button", { name: "Food", exact: true });
  await foodCategory.click();
  await expect(foodCategory).toHaveAttribute("aria-pressed", "true");
  await expect(foodCategory).toContainText("✓");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱990.00", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  const wallet = await releaseAppForWorker(page);
  await runWorkerCommand(page, "testRenameAccount", { name: "Everyday" });
  storageFault.current = null;
  await page.goto(wallet);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByText("Everyday", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Everyday", exact: true })).toContainText("₱990.00");
  await page.getByRole("button", { name: "View account Everyday", exact: true }).click();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Coffee", { exact: true })).toBeVisible();
  await expect(page.getByText(/Food · .* · Everyday/)).toBeVisible();
  await expect(page.getByText("−₱10.00 PHP", { exact: true })).toBeVisible();
});

/** Finish setup with a funded Cash account for expense journeys. */
async function fundedSetup(page) {
  await setup(page);
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,000.00");
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
}

async function discardEditedForm(page) {
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
}

/** Unload the app's database worker while keeping a same-origin page for fixture commands. */
async function releaseAppForWorker(page) {
  const appUrl = page.url();
  await page.goto("/icon-192.png");
  return appUrl;
}

/** Return a browser-local date offset from today for date-only journeys. */
async function localDateOffset(page, offsetDays) {
  return page.evaluate((offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }, offsetDays);
}

test("expense journey saves history and derives the offline account balance", async ({
  page,
}) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("12.345");
  await page.getByLabel("Expense note", { exact: true }).fill("Coffee");
  const yesterday = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  await page.getByLabel("Expense date", { exact: true }).fill(yesterday);
  const foodCategory = page.getByRole("button", { name: "Food", exact: true });
  await foodCategory.click();
  await expect(foodCategory).toHaveAttribute("aria-pressed", "true");
  await expect(foodCategory).toContainText("✓");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();

  await expect(page.getByRole("status")).toContainText("Expense saved");
  await expect(page.getByRole("status")).toHaveText("Expense saved.");
  await expect(page.getByText("₱987.65", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Coffee", { exact: true })).toBeVisible();
  await expect(page.getByText(/Food ·/)).toBeVisible();
  await expect(page.getByText(new RegExp(yesterday))).toBeVisible();
  await expect(page.getByText("−₱12.35 PHP", { exact: true })).toBeVisible();
});

test("income journey saves history and derives the account balance", async ({
  page,
}) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("12.345");
  await page.getByLabel("Income note", { exact: true }).fill("Paycheck");
  await page.getByRole("button", { name: "Salary", exact: true }).click();
  await page.getByRole("button", { name: "Save income", exact: true }).click();

  await expect(page.getByText("₱1,012.35", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Paycheck", { exact: true })).toBeVisible();
  await expect(page.getByText(/Salary · .* · Cash/)).toBeVisible();
  await expect(page.getByText(/₱12.35/)).toBeVisible();
});

test("JPY income rounds to whole yen in history and the derived balance", async ({
  page,
}) => {
  await page.goto("/");
  await continueOffline(page);
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip introduction", exact: true }).click();
  await page.getByRole("button", { name: "JPY Japanese Yen", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Opening balance (JPY)", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("12.5");
  await page.getByLabel("Income note", { exact: true }).fill("Interest");
  await page.getByRole("button", { name: "Save income", exact: true }).click();

  await expect(page.getByRole("status")).toHaveText("Income saved.");
  await expect(page.getByText("¥1,013", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText(/(?:JP)?¥13/)).toBeVisible();
});

test("income reduces the amount owed on a credit account", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Credit card");
  await page.getByRole("radio", { name: "Credit", exact: true }).click();
  await page.getByLabel("Credit limit (PHP)", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Add current balance", exact: true }).click();
  await page.getByLabel("Current balance (PHP)", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Credit card", exact: true }).click();
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("25");
  await page.getByLabel("Income note", { exact: true }).fill("Card payment");
  await page.getByRole("button", { name: "Save income", exact: true }).click();

  await expect(page.getByRole("status")).toHaveText("Income saved.");
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Card payment", { exact: true })).toBeVisible();
});

test("zero income is accepted only for a future planned date", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("greater than zero");

  const tomorrow = await localDateOffset(page, 1);
  await page.getByLabel("Income date", { exact: true }).fill(tomorrow);
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText(/Income · .* · Cash · Planned/)).toBeVisible();
  await expect(page.getByText(/₱0.00/)).toBeVisible();
});

test("a failed income outbox write rolls back before retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "income-outbox-write";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("10");
  await page.getByLabel("Income note", { exact: true }).fill("Paycheck");
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Simulated income pending operation failure",
  );
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();

  storageFault.current = null;
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByText("₱1,010.00", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Paycheck", { exact: true })).toHaveCount(1);
});

test("a lost income reply retries one stable operation", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "income-reply";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("10");
  await page.getByLabel("Income note", { exact: true }).fill("Paycheck");
  await page.getByRole("button", { name: "Salary", exact: true }).click();
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Save confirmation timed out");

  storageFault.current = null;
  await page.getByLabel("Income amount", { exact: true }).fill("15");
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "different income details",
  );
  await page.getByLabel("Income amount", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByText("₱1,010.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Paycheck", { exact: true })).toHaveCount(1);
  await expect(page.getByText(/₱10.00/)).toBeVisible();
});

test("an interrupted income write leaves the ledger available for retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "income-interrupt";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("10");
  await page.getByLabel("Income note", { exact: true }).fill("Paycheck");
  await page.getByRole("button", { name: "Save income", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Save confirmation timed out");
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();

  storageFault.current = null;
  await expect(async () => {
    if (await page.getByRole("alert").isVisible())
      await page.getByRole("button", { name: "Save income", exact: true }).click();
    await expect(page.getByText("₱1,010.00", { exact: true })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Paycheck", { exact: true })).toHaveCount(1);
});

test("JPY expense rounding uses whole yen in history and the derived balance", async ({
  page,
}) => {
  await page.goto("/");
  await continueOffline(page);
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip introduction", exact: true }).click();
  await page.getByRole("button", { name: "JPY Japanese Yen", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Opening balance (JPY)", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText(/¥1,000/);

  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("12.5");
  await page.getByLabel("Expense note", { exact: true }).fill("Train");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText(/(?:JP)?¥987/).last()).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText(/(?:JP)?¥13/)).toBeVisible();
});

test("an expense increases the amount owed on a credit account", async ({
  page,
}) => {
  await setup(page);
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Credit card");
  await page.getByRole("radio", { name: "Credit", exact: true }).click();
  await page.getByLabel("Credit limit (PHP)", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Add current balance", exact: true }).click();
  await page.getByLabel("Current balance (PHP)", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Credit card", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("25");
  await page.getByLabel("Expense note", { exact: true }).fill("Card purchase");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱125.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Card purchase", { exact: true })).toBeVisible();
  await expect(page.getByText("−₱25.00 PHP", { exact: true })).toBeVisible();
});

test("expense validation rejects zero and allows a future planned expense", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("greater than zero");

  await page.getByLabel("Expense amount", { exact: true }).fill("1");
  await page.getByLabel("Expense date", { exact: true }).fill("2099-01-01");
  await page.getByLabel("Expense note", { exact: true }).fill("Future expense");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Future expense", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log Future expense", exact: true })).toBeVisible();
});

test("failed expense write leaves history and balance unchanged before retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "expense-write";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Bus fare");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated expense write failure");
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  storageFault.current = null;
  await discardEditedForm(page);
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Your activity will appear here after your first entry.")).toBeVisible();
  await page.getByRole("button", { name: "Back to account", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Bus fare");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱990.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Bus fare", { exact: true })).toBeVisible();
});

test("pending operation failure rolls back its expense before retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "expense-outbox-write";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Market");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Simulated pending operation write failure",
  );
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();

  storageFault.current = null;
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("₱990.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Market", { exact: true })).toHaveCount(1);
});

test("a lost expense save reply retries the same operation without duplicating it", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "expense-reply";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Train fare");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Save confirmation timed out");

  storageFault.current = null;
  await page.getByLabel("Expense amount", { exact: true }).fill("11");
  await expect(async () => {
    await page.getByRole("button", { name: "Save expense", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(
      "different expense details",
      { timeout: 1000 },
    );
  }).toPass({ timeout: 20000 });
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(async () => {
    if (await page.getByRole("alert").isVisible())
      await page.getByRole("button", { name: "Save expense", exact: true }).click();
    await expect(page.getByText("₱990.00", { exact: true })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Train fare", { exact: true })).toHaveCount(1);
  await expect(page.getByText("−₱10.00 PHP", { exact: true })).toBeVisible();
});

test("an interrupted expense write leaves the ledger available for retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "expense-interrupt";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  await page.getByLabel("Expense note", { exact: true }).fill("Taxi fare");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Save confirmation timed out");
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();

  storageFault.current = null;
  await expect(async () => {
    if (await page.getByRole("alert").isVisible())
      await page.getByRole("button", { name: "Save expense", exact: true }).click();
    await expect(page.getByText("₱990.00", { exact: true })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Taxi fare", { exact: true })).toHaveCount(1);
});

test("income and expense records survive full offline browser closure and allow another write", async ({
  browserName,
  baseURL,
}) => {
  const browserType = browserName === "webkit" ? webkit : chromium;
  const directory = await mkdtemp(join(tmpdir(), "kuwi-expense-browser-"));
  let context = await browserType.launchPersistentContext(directory, { baseURL });
  try {
    let page = await context.newPage();
    await fundedSetup(page);
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.getByLabel("Expense amount", { exact: true }).fill("12.35");
    await page.getByLabel("Expense note", { exact: true }).fill("Coffee");
    await page.getByRole("button", { name: "Food", exact: true }).click();
    await page.getByRole("button", { name: "Save expense", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Expense saved.");
    await page.getByRole("button", { name: "Add income", exact: true }).click();
    await page.getByLabel("Income amount", { exact: true }).fill("20");
    await page.getByLabel("Income note", { exact: true }).fill("Paycheck");
    await page.getByRole("button", { name: "Bonus", exact: true }).click();
    await page.getByRole("button", { name: "Save income", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Income saved.");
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
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
    await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,007.65");
    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Add income", exact: true }).click();
    await page.getByLabel("Income amount", { exact: true }).fill("2.35");
    await page.getByLabel("Income note", { exact: true }).fill("Interest");
    await page.getByRole("button", { name: "Save income", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Income saved.");
    await page.getByRole("button", { name: "Transaction history", exact: true }).click();
    await expect(page.getByText("Coffee", { exact: true })).toBeVisible();
    await expect(page.getByText("Paycheck", { exact: true })).toBeVisible();
    await expect(page.getByText("Interest", { exact: true })).toBeVisible();
  } finally {
    try {
      await context.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});

test("number pad matches the observed PHP example and blank name uses Cash", async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel("Account name", { exact: true }).fill("   ");
  await page
    .getByRole("button", { name: "Use number pad", exact: true })
    .click();
  for (const digit of ["1", "2", "3", "4", ".", "5", "6", "7"])
    await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByLabel("Opening balance (PHP)", { exact: true }),
  ).toHaveValue("1234.56");
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByText("Cash", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
});

test("worker interruption during setup rolls back before retry", async ({
  page,
  storageFault,
}) => {
  storageFault.current = "interrupt";
  storageFault.disableCache = true;
  await setup(page);
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Save confirmation timed out",
  );
  storageFault.current = null;
  // Chromium can release a terminated worker's lock after the timeout is displayed.
  // Exercise the visible retry until the new worker owns the preserved database.
  await page.goto("/");
  const retry = page.getByRole("button", { name: "Retry opening", exact: true });
  await expect(async () => {
    if (await retry.isVisible()) await retry.click();
    await expect(
      page.getByRole("button", { name: "Continue offline", exact: true }),
    ).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
  await setup(page, false);
  await page
    .getByRole("button", { name: "Save my account", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("same-currency transfer moves funds, records its fee, and reopens offline", async ({
  browserName,
  baseURL,
}) => {
  const browserType = browserName === "webkit" ? webkit : chromium;
  const directory = await mkdtemp(join(tmpdir(), "kuwi-transfer-browser-"));
  let context = await browserType.launchPersistentContext(directory, { baseURL });
  try {
    let page = await context.newPage();
    await fundedSetup(page);
    await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
    await page.getByRole("button", { name: "Add wallet", exact: true }).click();
    await page.getByLabel("Account name", { exact: true }).fill("Savings");
    await page.getByRole("button", { name: "Save account", exact: true }).click();
    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();

    await expect(page.getByLabel("From account", { exact: true }).locator("option:checked")).toHaveText("Cash");
    await expect(page.getByLabel("To account", { exact: true }).locator("option:checked")).toHaveText("Savings");
    await page.getByLabel("Transfer amount", { exact: true }).fill("975");
    await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("25");
    await page.getByLabel("Transfer note", { exact: true }).fill("Move emergency cash");
    const tomorrow = await page.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() + 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    });
    await page.getByLabel("Transfer date", { exact: true }).fill(tomorrow);
    await page.getByRole("button", { name: "Save transfer", exact: true }).click();

    await expect(page.getByText("₱0.00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
    await expect(page.getByRole("button", { name: "View account Savings", exact: true })).toContainText("₱975.00");
    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Transaction history", exact: true }).click();
    await expect(page.getByText("Move emergency cash", { exact: true })).toBeVisible();
    await expect(page.getByText("Transfer to Savings", { exact: true })).toBeVisible();
    await expect(page.getByText("Bank transfer fee to Savings", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit Bank transfer fee to Savings", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete Bank transfer fee to Savings", exact: true })).toHaveCount(0);
    await expect(page.getByText(/Fees · .* · Cash/)).toBeVisible();
    await expect(page.getByText("Fee out: −₱25.00 PHP", { exact: true })).toBeVisible();

    await page.evaluate(async () => navigator.serviceWorker.ready);
    await context.close();
    context = await browserType.launchPersistentContext(directory, { baseURL, offline: true });
    page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
    await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱0.00");
    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Transaction history", exact: true }).click();
    await expect(page.getByText("Move emergency cash", { exact: true })).toBeVisible();
    await expect(page.getByText("Bank transfer fee to Savings", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit Bank transfer fee to Savings", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete Bank transfer fee to Savings", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Back to account", exact: true }).click();
    await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
    await page.getByRole("button", { name: "View account Savings", exact: true }).click();
    await page.getByRole("button", { name: "Transaction history", exact: true }).click();
    await expect(page.getByText("Transfer from Cash", { exact: true })).toBeVisible();
    await expect(page.getByText("Move emergency cash", { exact: true })).toBeVisible();
    await expect(page.getByText(/\+₱975\.00 PHP/, { exact: true })).toHaveCount(2);
  } finally {
    try {
      await context.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});

test("transfer input truncates excess precision and blocks invalid amounts or insufficient funds", async ({
  page,
}) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();

  await page.getByLabel("Transfer amount", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("greater than zero");

  await page.getByLabel("Transfer amount", { exact: true }).fill("1.234");
  await expect(page.getByLabel("Transfer amount", { exact: true })).toHaveValue("1.23");

  await page.getByLabel("Transfer amount", { exact: true }).fill("975");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("25.019");
  await expect(page.getByLabel("Transfer fee (optional)", { exact: true })).toHaveValue("25.01");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Not enough balance");
  await discardEditedForm(page);
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
});

test("credit transfers use available credit and add the principal and fee to the owed balance", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Credit card");
  await page.getByRole("radio", { name: "Credit", exact: true }).click();
  await page.getByLabel("Credit limit (PHP)", { exact: true }).fill("150");
  await page.getByRole("button", { name: "Add current balance", exact: true }).click();
  await page.getByLabel("Current balance (PHP)", { exact: true }).fill("50");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Credit card", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await expect(page.getByText("₱100.00", { exact: true })).toBeVisible();
  await page.getByLabel("To account", { exact: true }).selectOption({ label: "Cash" });
  await page.getByLabel("Transfer amount", { exact: true }).fill("95.01");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Not enough available credit");

  await page.getByLabel("Transfer amount", { exact: true }).fill("95");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByText("₱150.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱95.00");
});

test("transfer retries reuse one operation and reject conflicting operation IDs", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "transfer-reply";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Save confirmation timed out");
  storageFault.current = null;
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByText("₱895.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Savings", exact: true })).toContainText("₱100.00");
  storageFault.current = null;

  const wallet = await releaseAppForWorker(page);
  const saved = await runWorkerCommand(page, "state");
  const cash = saved.accounts.find((account) => account.name === "Cash");
  const savings = saved.accounts.find((account) => account.name === "Savings");
  const operationId = "stable-transfer-operation";
  const input = {
    operationId,
    fromAccountId: cash.id,
    toAccountId: savings.id,
    amountMinor: 1000,
    receivedAmountMinor: 1000,
    exchangeRate: "1",
    feeMinor: 0,
    date: new Date().toISOString().slice(0, 10),
    note: "Worker retry",
  };
  const first = await runWorkerCommand(page, "createTransfer", input);
  expect(first.replayed).toBe(false);
  const replay = await runWorkerCommand(page, "createTransfer", input);
  expect(replay.replayed).toBe(true);
  const conflict = await page.evaluate(async ({ input }) => {
    const worker = new Worker("/db-worker.js", { type: "module" });
    const send = (id, command, args = {}) => new Promise((resolve) => {
      worker.addEventListener("message", ({ data }) => {
        if (data.id === id) resolve(data);
      });
      worker.postMessage({ id, command, args });
    });
    const response = await send(1, "createTransfer", { ...input, amountMinor: 2000 });
    await send(2, "close");
    worker.terminate();
    return response;
  }, { input });
  expect(conflict.error).toContain("different transfer details");
  await page.goto(wallet);
  await expect(page.getByRole("heading", { name: "Wallet", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱885.00");
});

test("a failed transfer operation marker rolls back both accounts and its fee", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "transfer-outbox-write";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated transfer operation failure");
  storageFault.current = null;
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByText("₱895.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Bank transfer fee to Savings", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Transfer to Savings", { exact: true })).toHaveCount(1);
});

test("a failed linked fee write rolls back the transfer and preserves the form for retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "transfer-fee-write";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated transfer fee write failure");
  storageFault.current = null;
  await discardEditedForm(page);
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByText("₱895.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Savings", exact: true })).toContainText("₱100.00");
});

test("a failed fee sync marker rolls back both transfer effects before retry", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "transfer-fee-outbox-write";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated transfer fee pending operation failure");
  storageFault.current = null;
  await discardEditedForm(page);
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByText("₱895.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Savings", exact: true })).toContainText("₱100.00");
});

test("an interrupted transfer retries after the uncommitted account effects roll back", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "transfer-interrupt";
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("100");
  await page.getByLabel("Transfer fee (optional)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Save confirmation timed out");
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();

  storageFault.current = null;
  await expect(async () => {
    if (await page.getByRole("alert").isVisible())
      await page.getByRole("button", { name: "Save transfer", exact: true }).click();
    await expect(page.getByText("₱895.00", { exact: true })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Bank transfer fee to Savings", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Transfer to Savings", { exact: true })).toHaveCount(1);
});

test("JPY expenses and transfers use whole yen in history and derived balances", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Continue offline", exact: true }).click();
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip introduction", exact: true }).click();
  await page.getByRole("button", { name: "JPY Japanese Yen", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Opening balance (JPY)", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText(/¥1,000/);

  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("12.5");
  await page.getByLabel("Expense note", { exact: true }).fill("Train");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Expense saved.");
  await expect(page.getByText("¥987", { exact: true }).last()).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText(/(?:JP)?¥13/)).toBeVisible();

  await page.getByRole("button", { name: "Back to account", exact: true }).click();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Savings");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await page.getByLabel("Transfer amount", { exact: true }).fill("12.5");
  await expect(page.getByLabel("Transfer amount", { exact: true })).toHaveValue("12");
  await page.getByLabel("Transfer amount", { exact: true }).fill("13");
  await page.getByRole("button", { name: "Save transfer", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Transfer saved.");
  await expect(page.getByText("¥974", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Savings", exact: true })).toContainText(/¥13/);
});

test("transfer eligibility is visible and cross-currency accounts remain eligible", async ({
  page,
}) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Investments");
  await page.getByRole("radio", { name: "Assets", exact: true }).click();
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Foreign cash");
  await page.getByRole("button", { name: "USD US Dollar", exact: true }).click();
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  await expect(page.getByLabel("To account", { exact: true })).toContainText("Foreign cash");
  await expect(page.getByLabel("Exchange rate", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save transfer", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await releaseAppForWorker(page);

  const state = await runWorkerCommand(page, "state");
  const cash = state.accounts.find((account) => account.name === "Cash");
  const investments = state.accounts.find((account) => account.name === "Investments");
  const foreignCash = state.accounts.find((account) => account.name === "Foreign cash");
  const errors = await page.evaluate(async ({ cashId, assetsId, foreignId, date }) => {
    const worker = new Worker("/db-worker.js", { type: "module" });
    let id = 1;
    const send = (command, args = {}) => new Promise((resolve) => {
      const requestId = id++;
      const onMessage = ({ data }) => {
        if (data.id !== requestId) return;
        worker.removeEventListener("message", onMessage);
        resolve(data);
      };
      worker.addEventListener("message", onMessage);
      worker.postMessage({ id: requestId, command, args });
    });
    const base = { amountMinor: 100, receivedAmountMinor: 100, exchangeRate: "1", feeMinor: 0, date };
    const cases = [
      { operationId: "invalid-identical", fromAccountId: cashId, toAccountId: cashId },
      { operationId: "invalid-missing", fromAccountId: cashId, toAccountId: "missing-account" },
      { operationId: "invalid-assets", fromAccountId: cashId, toAccountId: assetsId },
    ];
    const messages = [];
    for (const input of cases) {
      const response = await send("createTransfer", { ...base, ...input });
      messages.push(response.error);
    }
    const crossCurrency = await send("createTransfer", {
      ...base,
      operationId: "cross-currency-valid",
      fromAccountId: cashId,
      toAccountId: foreignId,
      receivedAmountMinor: 1,
      exchangeRate: "0.018",
    });
    messages.push(crossCurrency.error ?? null);
    await send("close");
    worker.terminate();
    return messages;
  }, {
    cashId: cash.id,
    assetsId: investments.id,
    foreignId: foreignCash.id,
    date: new Date().toISOString().slice(0, 10),
  });
  expect(errors).toEqual([
    "Choose two different accounts.",
    "Choose available transfer accounts.",
    "Transfers require a debit or credit source and a debit destination.",
    null,
  ]);
  const ledger = await runWorkerCommand(page, "ledger", { accountId: cash.id });
  expect(ledger.account.balance_minor).toBe(99900);
  expect(ledger.transfers).toEqual([
    expect.objectContaining({
      amount_minor: 100,
      received_amount_minor: 1,
      exchange_rate: "0.018",
      to_currency_code: "USD",
    }),
  ]);
});

test("Home summarizes posted activity and keeps planned entries out of totals", async ({ page }) => {
  await fundedSetup(page);
  const today = await localDateOffset(page, 0);
  const tomorrow = await localDateOffset(page, 1);

  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("20.00");
  await page.getByLabel("Expense note", { exact: true }).fill("Market lunch");
  await page.getByLabel("Expense date", { exact: true }).fill(today);
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: "Save expense", exact: true }).click();

  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("30.00");
  await page.getByLabel("Expense note", { exact: true }).fill("Planned groceries");
  await page.getByLabel("Expense date", { exact: true }).fill(tomorrow);
  await page.getByRole("button", { name: "Save expense", exact: true }).click();

  await page.getByRole("button", { name: "Add income", exact: true }).click();
  await page.getByLabel("Income amount", { exact: true }).fill("100.00");
  await page.getByLabel("Income note", { exact: true }).fill("Payday");
  await page.getByRole("button", { name: "Salary", exact: true }).click();
  await page.getByRole("button", { name: "Save income", exact: true }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByText("Welcome back, Anthony.", { exact: true })).toBeVisible();
  await expect(page.getByText("₱100.00", { exact: true })).toBeVisible();
  await expect(page.getByText("₱20.00", { exact: true })).toHaveCount(3);
  await expect(page.getByText("Food", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Planned", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Planned expense, Planned groceries, −₱30\.00 PHP/ })).toBeVisible();
  const dateRange = page.getByTestId("home-summary-range");
  const weeklyRange = await dateRange.textContent();
  const spendingPeriod = page.getByRole("group", { name: "Spending period" });
  await spendingPeriod.getByRole("button", { name: "Day", exact: true }).click();
  await expect(dateRange).not.toHaveText(weeklyRange);
  const dailyRange = await dateRange.textContent();
  await spendingPeriod.getByRole("button", { name: "Month" }).click();
  await expect(spendingPeriod.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
  await expect(dateRange).not.toHaveText(dailyRange);
});

test("Home keeps currency summaries separate and switches the visible totals", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("USD wallet");
  await page.getByRole("button", { name: "USD US Dollar", exact: true }).click();
  await page.getByRole("button", { name: "Save account", exact: true }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true }).click();
  await page.getByRole("button", { name: "Wallet, Cash · PHP", exact: true }).click();
  await page.getByRole("button", { name: /USD wallet · USD/ }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("12.34");
  await page.getByRole("button", { name: "Add note (optional)", exact: true }).click();
  await page.getByLabel("Expense note", { exact: true }).fill("Foreign currency meal");
  await page.getByRole("button", { name: "Category, Other", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: "Save expense", exact: true }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByText("Other currencies are totaled separately.", { exact: true })).toBeVisible();
  await expect(page.getByText("No spending yet", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Currency USD", exact: true }).click();
  await expect(page.getByText("$12.34", { exact: true })).toHaveCount(3);
  await expect(page.getByRole("button", { name: /Posted expense, Foreign currency meal, −\$12\.34 USD/ })).toBeVisible();
  await expect(page.getByText("Food", { exact: true })).toHaveCount(1);
});

test("Home shows net worth and recent activity with quick entry on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await fundedSetup(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByText("Net worth", { exact: true })).toBeVisible();
  await expect(page.getByText("₱1,000.00", { exact: true })).toBeVisible();
  await expect(page.getByTestId("home-mascot")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity", exact: true })).toBeVisible();
  const addButton = page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true });
  await expect(addButton).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const pill = navigation.locator("#main-navigation-pill");
  await expect(pill).toBeVisible();
  await expect(pill.getByRole("button", { name: "Add transaction", exact: true })).toHaveCount(0);
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 320);

  await addButton.click();
  await expect(page.getByRole("button", { name: "Wallet, Cash · PHP", exact: true })).toBeVisible();
  await page.getByLabel("Expense amount", { exact: true }).fill("25");
  await page.getByRole("button", { name: "Add note (optional)", exact: true }).click();
  await page.getByLabel("Expense note", { exact: true }).fill("Market lunch");
  await page.getByRole("button", { name: "Category, Other", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByText("Market lunch", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Posted expense, Market lunch/ })).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => page.locator("body").evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(24, 34, 24)");
  await expect(addButton.locator("svg path")).toHaveCSS("stroke", "rgb(22, 51, 0)");
});

test("Empty Home spending controls remain reachable above navigation in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fundedSetup(page);
  await page.getByRole("button", { name: "Home", exact: true }).click();
  const periods = page.getByRole("group", { name: "Spending period" });

  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    for (const label of ["Day", "Week", "Month"]) {
      const control = periods.getByRole("button", { name: label, exact: true });
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box.y + box.height).toBeLessThan(844);
      const receivesTap = await control.evaluate((element, { x, y }) => {
        const hit = document.elementFromPoint(x, y);
        return Boolean(hit && (hit === element || element.contains(hit)));
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      expect(receivesTap).toBe(true);
      await control.click();
      await expect(control).toHaveAttribute("aria-pressed", "true");
    }
  }
});

test("Wallet quick entry records money out and eligible money in for the selected wallet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fundedSetup(page);
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Reserve");
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("300.00");
  await page.getByRole("button", { name: "Save account", exact: true }).click();

  const addButton = page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true });
  await expect(addButton).toBeVisible();
  await addButton.click();
  await expect(page.getByRole("heading", { name: "Add transaction", exact: true })).toBeVisible();
  const moneyOut = page.getByRole("button", { name: "Money out", exact: true });
  const moneyIn = page.getByRole("button", { name: "Money in", exact: true });
  await expect(moneyOut).toHaveAttribute("aria-pressed", "true");
  const amountField = page.getByLabel("Expense amount", { exact: true });
  const saveExpense = page.getByRole("button", { name: "Save expense", exact: true });
  await expect(amountField).toBeVisible();
  await expect(saveExpense).toBeVisible();
  const amountBox = await amountField.boundingBox();
  const saveBox = await saveExpense.boundingBox();
  expect(amountBox.y + amountBox.height).toBeLessThan(844);
  expect(saveBox.y).toBeGreaterThan(650);
  expect(saveBox.y + saveBox.height).toBeLessThan(844);
  await page.setViewportSize({ width: 320, height: 360 });
  await expect(saveExpense).toBeInViewport({ ratio: 1 });
  await saveExpense.click({ trial: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const defaults = page.getByTestId("quick-entry-defaults");
  await expect(defaults).toContainText("Cash · PHP");
  await expect(defaults).toContainText("Today");
  await expect(defaults).toContainText("Other");
  await expect(page.getByRole("button", { name: "Wallet, Cash · PHP", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Wallet, Cash · PHP", exact: true }).click();
  await page.getByRole("button", { name: /Reserve · PHP/ }).click();
  await expect(defaults).toContainText("Reserve · PHP");
  await page.getByRole("button", { name: "Category, Other", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await expect(page.getByRole("button", { name: "Category, Food", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Date, Today", exact: true }).click();
  const yesterday = await localDateOffset(page, -1);
  await page.getByLabel("Expense date", { exact: true }).fill(yesterday);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const yesterdayLabel = await page.evaluate((date) =>
    new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${date}T12:00:00`)),
  yesterday);
  await expect(defaults).toContainText(yesterdayLabel);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Add transaction", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wallet, Reserve · PHP", exact: true })).toBeVisible();
  await expect(defaults).toContainText("Other");
  await page.getByLabel("Expense amount", { exact: true }).fill("25.00");
  await page.getByRole("button", { name: "Add note (optional)", exact: true }).click();
  await page.getByLabel("Expense note", { exact: true }).fill("Reserve purchase");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();

  await addButton.click();
  await page.getByRole("button", { name: /Wallet, .* · PHP/ }).click();
  await page.getByRole("button", { name: /Reserve · PHP/ }).click();
  await moneyIn.click();
  await expect(moneyIn).toHaveAttribute("aria-pressed", "true");
  await moneyOut.click();
  await expect(moneyOut).toHaveAttribute("aria-pressed", "true");
  await expect(saveExpense).toBeInViewport({ ratio: 1 });
  await moneyIn.click();
  await expect(page.getByText("Amount (PHP)", { exact: true })).toBeVisible();
  await page.getByLabel("Income amount", { exact: true }).fill("40.00");
  await page.getByRole("button", { name: "Add note (optional)", exact: true }).click();
  await page.getByLabel("Income note", { exact: true }).fill("Cash refund");
  await page.getByRole("button", { name: "Save income", exact: true }).click();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "View account Reserve", exact: true }).click();
  await expect(page.getByText("₱315.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  await expect(page.getByText("Reserve purchase", { exact: true })).toBeVisible();
  await expect(page.getByText("Cash refund", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to account", exact: true }).click();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,000.00");
});

test("Quick entry closes cleanly and asks before discarding an edited draft", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fundedSetup(page);
  const addButton = page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true });
  await addButton.click();
  const amountField = page.getByLabel("Expense amount", { exact: true });
  await page.getByRole("button", { name: "Close", exact: true }).click();

  await addButton.click();
  await amountField.fill("19.50");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Discard changes?", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(amountField).toHaveValue("19.50");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();

  await addButton.click();
  await expect(amountField).toHaveValue("");
});

test("Quick entry starts with the wallet opened from its account details", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Reserve");
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("500");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Reserve", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true }).click();

  const selectedWallet = page.getByRole("button", { name: "Wallet, Reserve · PHP", exact: true });
  await expect(selectedWallet).toBeVisible();
  await expect(page.getByTestId("quick-entry-defaults")).toContainText("Reserve · PHP");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reserve", exact: true })).toBeVisible();
});

test("quick entry keeps its values when a save fails and retries from the same form", async ({
  page,
  storageFault,
}) => {
  storageFault.disableCache = true;
  storageFault.current = "expense-write";
  await page.setViewportSize({ width: 390, height: 844 });
  await fundedSetup(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("18.50");
  await page.getByRole("button", { name: "Add note (optional)", exact: true }).click();
  await page.getByLabel("Expense note", { exact: true }).fill("Failed quick save");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Simulated expense write failure");
  await expect(page.getByLabel("Expense amount", { exact: true })).toHaveValue("18.50");
  await expect(page.getByLabel("Expense note", { exact: true })).toHaveValue("Failed quick save");

  storageFault.current = null;
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Expense saved" })).toBeVisible();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByRole("button", { name: /Posted expense, Failed quick save/ })).toBeVisible();
});

test("All activity filters every wallet and returns from a focused history row", async ({ page }) => {
  await fundedSetup(page);

  async function addExpense(note, future = false) {
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.getByLabel("Expense amount", { exact: true }).fill("10");
    if (future) await page.getByLabel("Expense date", { exact: true }).fill(await localDateOffset(page, 1));
    await page.getByLabel("Expense note", { exact: true }).fill(note);
    await page.getByRole("button", { name: "Save expense", exact: true }).click();
  }

  await addExpense("Cash posted");
  await addExpense("Cash plan", true);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Reserve");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "View account Reserve", exact: true }).click();
  await addExpense("Reserve posted");
  await addExpense("Reserve plan", true);

  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "All activity", exact: true }).click();
  await expect(page.getByRole("heading", { name: "All activity", exact: true })).toBeVisible();
  await expect(page.getByText("Cash posted", { exact: true })).toBeVisible();
  await expect(page.getByText("Reserve posted", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Posted", exact: true }).click();
  await expect(page.getByText("Cash plan", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Reserve plan", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Planned", exact: true }).click();
  const walletFilter = page.getByRole("combobox", { name: "Wallet filter", exact: true });
  await walletFilter.selectOption({ label: "Reserve · PHP · Debit" });
  await expect(page.getByText("Reserve plan", { exact: true })).toBeVisible();
  await expect(page.getByText("Cash plan", { exact: true })).toHaveCount(0);
  await walletFilter.selectOption({ label: "Cash · PHP · Debit" });
  await expect(page.getByRole("button", { name: "Planned", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Cash plan", { exact: true })).toBeVisible();
  await expect(page.getByText("Reserve plan", { exact: true })).toHaveCount(0);
  await walletFilter.selectOption({ label: "Reserve · PHP · Debit" });
  await expect(page.getByText("Reserve plan", { exact: true })).toBeVisible();
  const plannedRow = page.getByRole("button", { name: /Planned expense, Reserve plan/ });
  await plannedRow.click();
  await expect(page.getByRole("heading", { name: "Transaction history", exact: true })).toBeVisible();
  await expect(page.locator("[id^=history-entry-expense]").filter({ hasText: "Reserve plan" })).toBeInViewport();
  await page.getByRole("button", { name: "Back to all activity", exact: true }).click();
  await expect(page.getByRole("heading", { name: "All activity", exact: true })).toBeVisible();
});

test("Quick entry confirms the save on Home and opens the selected row in history", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fundedSetup(page);
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.mouse.wheel(0, 1400);
  const addButton = page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Add transaction", exact: true });
  await addButton.click();
  await page.getByLabel("Expense amount", { exact: true }).fill("28.00");
  await page.getByRole("button", { name: "Add note (optional)", exact: true }).click();
  await page.getByLabel("Expense note", { exact: true }).fill("Coffee");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();

  await expect(page.getByRole("status").filter({ hasText: "Expense saved" })).toBeVisible();
  const savedRow = page.getByRole("button", { name: /Posted expense, Coffee/ });
  await expect(savedRow).toBeInViewport();
  const activityDomId = await savedRow.getAttribute("id");
  expect(activityDomId).toMatch(/^home-activity-expense:/);
  const transactionId = activityDomId.replace("home-activity-", "");

  await savedRow.click();
  await expect(page.getByRole("heading", { name: "Transaction history", exact: true })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("transactionId")).toBe(transactionId);
  await expect(page.locator(`[id="history-entry-${transactionId}"]`)).toBeInViewport();
});

test("currency confirmation returns focus to the wallet picker trigger", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Dollar wallet");
  await page.getByRole("button", { name: "USD US Dollar", exact: true }).click();
  await page.getByRole("button", { name: "Save account", exact: true }).click();

  await nav.getByRole("button", { name: "Add transaction", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("10");
  const walletTrigger = page.getByRole("button", { name: "Wallet, Cash · PHP", exact: true });
  await walletTrigger.click();
  const walletPicker = page.getByRole("dialog", { name: "Choose wallet", exact: true });
  await walletPicker.getByRole("button", { name: /Dollar wallet · USD/ }).click();
  await expect(page.getByRole("dialog", { name: "Confirm wallet currency change", exact: true })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(walletTrigger).toBeFocused();
});

test("Wallet shows net worth by currency and masks every total with balances", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Credit card");
  await page.getByRole("radio", { name: "Credit", exact: true }).click();
  await page.getByLabel("Credit limit (PHP)", { exact: true }).fill("9000");
  await page.getByRole("button", { name: "Add current balance", exact: true }).click();
  await page.getByLabel("Current balance (PHP)", { exact: true }).fill("200");
  await page.getByRole("button", { name: "Save account", exact: true }).click();

  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("USD savings");
  await page.getByRole("radio", { name: "Assets", exact: true }).click();
  await page.getByRole("button", { name: "USD US Dollar", exact: true }).click();
  await page.getByLabel("Opening balance (USD)", { exact: true }).fill("500");
  await page.getByRole("button", { name: "Save account", exact: true }).click();

  const phpTotals = page.getByTestId("net-worth-PHP");
  const usdTotals = page.getByTestId("net-worth-USD");
  await expect(phpTotals).toContainText("₱800.00");
  await expect(phpTotals).toContainText("₱1,000.00");
  await expect(phpTotals).toContainText("₱200.00");
  await expect(usdTotals).toContainText("$500.00");
  await expect(usdTotals).toContainText("$0.00");

  await page.getByRole("button", { name: "Hide balances", exact: true }).click();
  await expect(phpTotals).toContainText("••••••");
  await expect(usdTotals).toContainText("••••••");
  await expect(phpTotals.getByText("••••••").first()).toHaveAttribute("aria-label", "PHP net worth hidden");

  await page.getByRole("button", { name: "View account Credit card", exact: true }).click();
  await expect(page.getByText("Credit limit ••••••", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Balance hidden", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByLabel("PHP net worth hidden", { exact: true })).toBeVisible();
});

test("Wallet groups and balance visibility persist as local preferences", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Wallet settings", exact: true }).click();
  await page.getByRole("button", { name: "Create a group", exact: true }).click();
  await page.getByLabel("Group name", { exact: true }).fill("Everyday");
  await page.getByRole("button", { name: "Create group", exact: true }).click();
  await page.getByRole("button", { name: "Move to group for Cash", exact: true }).click();
  await page.getByRole("button", { name: "Everyday", exact: true }).click();
  const group = page.getByRole("button", { name: "Everyday, 1 account", exact: true });
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hide balances", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("••••••");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Everyday, 1 account", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show balances", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("••••••");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByText("Welcome back, Anthony.", { exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Wallet" }).click();
  await expect(page.getByRole("heading", { name: "Wallet" })).toBeVisible();
});

test("Ctrl+Enter leaves an open transaction picker intact and saves after it closes", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Add transaction", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("25");

  for (const [trigger, dialogName] of [
    ["Category, Other", "Choose category"],
    ["Wallet, Cash · PHP", "Choose wallet"],
    ["Date, Today", "Choose date"],
  ]) {
    const pickerTrigger = page.getByRole("button", { name: trigger, exact: true });
    await pickerTrigger.click();
    const dialog = page.getByRole("dialog", { name: dialogName, exact: true });
    await expect(dialog).toBeVisible();
    if (dialogName === "Choose category")
      await expect(dialog.getByRole("button", { name: "Other", exact: true })).toHaveAttribute("aria-pressed", "true");
    if (dialogName === "Choose wallet")
      await expect(dialog.getByRole("button", { name: "Cash · PHP" })).toHaveAttribute("aria-pressed", "true");
    if (dialogName === "Choose date")
      await expect(dialog.getByRole("button", { name: "Today", exact: true })).toHaveAttribute("aria-pressed", "true");
    const firstOption = dialog.getByRole("button").first();
    await firstOption.focus();
    await page.keyboard.press(dialogName === "Choose wallet" ? "Meta+Enter" : "Control+Enter");
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.getByLabel("Expense amount", { exact: true })).toHaveValue("25");
    await dialog.getByRole("button", { name: "Done", exact: true }).click();
    await expect(pickerTrigger).toBeFocused();
  }

  await page.getByRole("button", { name: "Category, Other", exact: true }).click();
  const categoryDialog = page.getByRole("dialog", { name: "Choose category", exact: true });
  await categoryDialog.getByRole("button", { name: "Food", exact: true }).click();
  await expect(page.getByRole("button", { name: "Category, Food", exact: true })).toBeFocused();
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("status").filter({ hasText: "Expense saved" })).toHaveText("Expense saved.");
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱975.00");
});

test("quick-entry date picker describes an existing validation error", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Add transaction", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("5");
  const defaults = page.getByTestId("quick-entry-defaults");
  await defaults.getByRole("button", { name: /^Date,/ }).click();
  const date = page.getByLabel("Expense date", { exact: true });
  await date.fill("");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByText("Choose a valid expense date.", { exact: true })).toBeVisible();

  await defaults.getByRole("button", { name: /^Date,/ }).click();
  await expect(date).toHaveAttribute("aria-invalid", "true");
  await expect(date).toHaveAttribute("aria-describedby", "transaction-date-error");
  await expect(page.locator("#transaction-date-error")).toHaveText("Choose a valid expense date.");
});

test("account forms follow Back and Forward without hiding Wallet navigation or saving drafts", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Unsaved wallet");

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Wallet", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  for (const name of ["Home", "Activity", "Wallet", "Budgets", "Add transaction"])
    await expect(nav.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Unsaved wallet", exact: true })).toHaveCount(0);

  await page.goForward();
  await expect(page.getByRole("heading", { name: "New account", exact: true })).toBeVisible();
  await expect(page.getByLabel("Account name", { exact: true })).toHaveValue("Unsaved wallet");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Wallet", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Edit account details", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Pending rename");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Cash", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Edit account", exact: true })).toBeVisible();
  await expect(page.getByLabel("Account name", { exact: true })).toHaveValue("Pending rename");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Cash", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to Wallet", exact: true })).toBeVisible();
});

test("setup headings, currency selection, and the number pad work in a short viewport", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Make yourself at home.", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Continue offline", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What should Kuwi call you?", level: 1 })).toBeVisible();
  await page.getByLabel("Preferred name", { exact: true }).fill("Anthony");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A little more clarity.", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Skip introduction", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your main currency", level: 1 })).toBeVisible();
  const php = page.getByRole("button", { name: "PHP Philippine Peso", exact: true });
  const usd = page.getByRole("button", { name: "USD US Dollar", exact: true });
  await expect(php).toHaveAttribute("aria-pressed", "true");
  await usd.click();
  await expect(usd).toHaveAttribute("aria-pressed", "true");
  await expect(php).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your first account", level: 1 })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 256 });
  const openPad = page.getByRole("button", { name: "Use number pad", exact: true });
  await openPad.click();
  const dialog = page.getByRole("dialog", { name: "Opening balance", exact: true });
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(openPad).toBeFocused();

  await openPad.click();
  for (const label of ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "Delete digit"]) {
    const key = dialog.getByRole("button", { name: label, exact: true });
    await key.scrollIntoViewIfNeeded();
    await expect(key).toBeInViewport();
  }
  await expect(dialog.getByRole("button", { name: "Done", exact: true })).toBeInViewport();
  await dialog.getByRole("button", { name: "1", exact: true }).click();
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(openPad).toBeFocused();
  await expect(page.getByLabel("Opening balance (USD)", { exact: true })).toHaveValue("1");
});

test("shared confirmation and Move to group dialogs have names and restore focus", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Discard me");
  const close = page.getByRole("button", { name: "Close", exact: true });
  await close.click();
  const confirmation = page.getByRole("dialog", { name: "Discard changes?", exact: true });
  await expect(confirmation).toBeVisible();
  await expect.poll(() => confirmation.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(confirmation).toHaveCount(0);
  await expect(close).toBeFocused();

  await close.click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Wallet", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "View account Discard me", exact: true })).toHaveCount(0);

  const move = page.getByRole("button", { name: "Move to group for Cash", exact: true });
  await move.click();
  const moveDialog = page.getByRole("dialog", { name: "Move to group", exact: true });
  await expect(moveDialog).toBeVisible();
  await expect.poll(() => moveDialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(moveDialog).toHaveCount(0);
  await expect(move).toBeFocused();
});

test("form field boundaries meet 3:1 against surrounding colors in light and dark appearance", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  await page.getByLabel("Account name", { exact: true }).fill("Reserve");
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("200");
  await page.getByRole("button", { name: "Save account", exact: true }).click();
  await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  const fromAccount = page.getByLabel("From account", { exact: true });
  const toAccount = page.getByLabel("To account", { exact: true });
  const transferAmount = page.getByLabel("Transfer amount", { exact: true });

  const contrast = (color, background) => page.evaluate(([colorValue, backgroundValue]) => {
    const channel = (value) => {
      const part = Number(value) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (value) => {
      const [red, green, blue] = value.match(/[0-9.]+/g).map(channel);
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const first = luminance(colorValue);
    const second = luminance(backgroundValue);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  }, [color, background]);
  const checkBoundary = async (field) => {
    const colors = await field.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        border: style.borderTopColor,
        background: style.backgroundColor,
        outside: getComputedStyle(document.body).backgroundColor,
      };
    });
    expect(await contrast(colors.border, colors.background)).toBeGreaterThanOrEqual(3);
    expect(await contrast(colors.border, colors.outside)).toBeGreaterThanOrEqual(3);
  };

  const openExpense = async () => {
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await nav.getByRole("button", { name: "Wallet", exact: true }).click();
    await page.getByRole("button", { name: "View account Cash", exact: true }).click();
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
  };
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await checkBoundary(fromAccount);
    await checkBoundary(toAccount);
    await checkBoundary(transferAmount);
    await openExpense();
    const date = page.getByLabel("Expense date", { exact: true });
    const amount = page.getByLabel("Expense amount", { exact: true });
    await amount.fill("1");
    await checkBoundary(amount);
    await checkBoundary(date);
    await date.fill("");
    await page.getByRole("button", { name: "Save expense", exact: true }).click();
    await expect(date).toHaveAttribute("aria-invalid", "true");
    await expect.poll(() => date.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await page.getByRole("button", { name: "Back to Wallet", exact: true }).click();
    await page.getByRole("button", { name: "Transfer between accounts", exact: true }).click();
  }

  await page.getByRole("button", { name: "Close", exact: true }).click();
  await nav.getByRole("button", { name: "Budgets", exact: true }).click();
  await page.getByRole("button", { name: "Create budget", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: "Budget period, Monthly", exact: true }).click();
  await page.getByRole("radio", { name: "Bi-weekly", exact: true }).click();
  const cycleStart = page.getByLabel("Bi-weekly cycle start", { exact: true });
  const cycleEnd = page.getByLabel("Bi-weekly cycle end", { exact: true });
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await checkBoundary(cycleStart);
    await checkBoundary(cycleEnd);
  }
});

test("Activity and account history paginate large ledgers and preserve a focused older row", async ({ page }) => {
  await fundedSetup(page);
  await releaseAppForWorker(page);
  const yesterday = await localDateOffset(page, -1);
  const tomorrow = await localDateOffset(page, 1);
  const state = await runWorkerCommand(page, "state");
  const accountId = state.accounts[0].id;
  const otherAccount = await runWorkerCommand(page, "account.create", {
    operationId: "audit-other-wallet",
    name: "Other wallet",
    type: "debit",
    currency: "PHP",
    balanceMinor: 10000,
  });
  const posted = Array.from({ length: 60 }, (_, index) => ({
    command: "createExpense",
    args: {
      operationId: `audit-posted-${index}`,
      accountId,
      categoryId: "food",
      amountMinor: 100,
      date: index === 0 ? "2010-01-01" : yesterday,
      planned: false,
      note: `Posted ${String(index).padStart(2, "0")}`,
    },
  }));
  const planned = Array.from({ length: 10 }, (_, index) => ({
    command: "createExpense",
    args: {
      operationId: `audit-planned-${index}`,
      accountId,
      categoryId: "food",
      amountMinor: 100,
      date: tomorrow,
      planned: true,
      note: `Planned ${index}`,
    },
  }));
  await runWorkerCommands(page, [
    ...posted,
    ...planned,
    {
      command: "createExpense",
      args: {
        operationId: "audit-other-wallet-posted",
        accountId: otherAccount.id,
        categoryId: "food",
        amountMinor: 100,
        date: yesterday,
        planned: false,
        note: "Other wallet recent",
      },
    },
    {
      command: "createTransfer",
      args: {
        operationId: "audit-old-history-transfer",
        fromAccountId: accountId,
        toAccountId: otherAccount.id,
        amountMinor: 100,
        receivedAmountMinor: 100,
        exchangeRate: "1",
        feeMinor: 0,
        date: "2010-01-01",
        note: "Old transfer",
      },
    },
  ]);
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });

  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "View account Cash", exact: true }).click();
  await page.getByRole("button", { name: "Transaction history", exact: true }).click();
  const historyRows = page.locator('[id^="history-entry-"]');
  await expect.poll(() => historyRows.count()).toBe(40);
  await expect(page.getByText("Posted 00", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Show older entries", exact: true }).click();
  await expect(historyRows).toHaveCount(71);
  await expect(page.getByText("Posted 00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to account", exact: true }).click();

  await nav.getByRole("button", { name: "Activity", exact: true }).click();
  const activityRows = page.locator('[id^="activity-"]');
  await expect(page.getByText("72 entries", { exact: true })).toBeVisible();
  await expect.poll(() => activityRows.count()).toBeLessThanOrEqual(50);
  await expect(page.getByRole("button", { name: "Show older activity", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Posted", exact: true }).click();
  const walletFilter = page.getByRole("combobox", { name: "Wallet filter", exact: true });
  await walletFilter.selectOption(accountId);
  await expect(page.getByText("61 entries · Cash", { exact: true })).toBeVisible();
  await expect.poll(() => activityRows.count()).toBe(50);
  await expect(page.getByText("Other wallet recent", { exact: true })).toHaveCount(0);
  await expect(activityRows.first()).toHaveAttribute("aria-label", /Posted expense, Posted 59/);
  await page.getByRole("button", { name: "Show older activity", exact: true }).click();
  await expect(page.getByRole("button", { name: /Posted expense, Posted 00/ })).toBeVisible();
  await expect(activityRows).toHaveCount(61);
  await expect(activityRows.first()).toHaveAttribute("aria-label", /Posted expense, Posted 59/);
  await expect(activityRows.last()).toHaveAttribute("aria-label", /Posted expense, Posted 00/);
  const recentDate = await page.evaluate((date) => new Intl.DateTimeFormat("en-PH", {
    month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`)), yesterday);
  await expect(page.getByText(recentDate, { exact: true })).toHaveCount(1);
  const oldestDate = await page.evaluate(() => new Intl.DateTimeFormat("en-PH", {
    month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  }).format(new Date("2010-01-01T00:00:00.000Z")));
  await expect(page.getByText(oldestDate, { exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Posted transfer, Old transfer/ })).toBeVisible();
  await page.getByRole("button", { name: /Posted transfer, Old transfer/ }).click();
  await expect(page.getByRole("heading", { name: "Transaction history", exact: true })).toBeVisible();
  await expect(page.locator('[id^="history-entry-transfer:"]').filter({ hasText: "Old transfer" })).toBeInViewport();
});

test("custom radio groups follow arrow keys with one tab stop", async ({ page }) => {
  await fundedSetup(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add wallet", exact: true }).click();
  const accountTypes = page.getByRole("radiogroup", { name: "Account type", exact: true });
  const debit = accountTypes.getByRole("radio", { name: "Debit", exact: true });
  const assets = accountTypes.getByRole("radio", { name: "Assets", exact: true });
  await expect(debit).toHaveAttribute("tabindex", "0");
  await expect(assets).toHaveAttribute("tabindex", "-1");
  await debit.focus();
  await page.keyboard.press("ArrowRight");
  await expect(assets).toBeFocused();
  await expect(assets).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(debit).toBeFocused();
  await page.getByLabel("Account name", { exact: true }).fill("Reserve");
  await page.getByRole("button", { name: "Save account", exact: true }).click();

  await nav.getByRole("button", { name: "Budgets", exact: true }).click();
  await page.getByRole("button", { name: "Create budget", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  const budgetTypes = page.getByRole("radiogroup", { name: "Budget type", exact: true });
  const fixed = budgetTypes.getByRole("radio", { name: "Fixed amount", exact: true });
  const percentage = budgetTypes.getByRole("radio", { name: "Percentage of income", exact: true });
  await fixed.focus();
  await page.keyboard.press("ArrowRight");
  await expect(percentage).toBeFocused();
  await expect(percentage).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Budget period, Monthly", exact: true }).click();
  const periods = page.getByRole("radiogroup", { name: "Budget period", exact: true });
  const monthly = periods.getByRole("radio", { name: "Monthly", exact: true });
  const biweekly = periods.getByRole("radio", { name: "Bi-weekly", exact: true });
  await monthly.focus();
  await page.keyboard.press("ArrowUp");
  await expect(biweekly).toBeFocused();
  await expect(biweekly).toHaveAttribute("aria-checked", "true");
});

test("small-screen transaction, budget, and wallet controls meet 44px touch targets", async ({ page }) => {
  await fundedSetup(page);
  await page.setViewportSize({ width: 320, height: 568 });
  const nav = page.getByRole("navigation", { name: "Main navigation" });

  await nav.getByRole("button", { name: "Add transaction", exact: true }).click();
  const noteToggle = page.getByRole("button", { name: "Add note (optional)", exact: true });
  await expect.poll(() => noteToggle.boundingBox().then((box) => box.height)).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Close", exact: true }).click();

  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  const editWallet = page.getByRole("button", { name: "Edit account Cash", exact: true });
  await expect.poll(() => editWallet.boundingBox().then((box) => box.width)).toBeGreaterThanOrEqual(44);
  await expect.poll(() => editWallet.boundingBox().then((box) => box.height)).toBeGreaterThanOrEqual(44);

  await nav.getByRole("button", { name: "Budgets", exact: true }).click();
  await page.getByRole("button", { name: "Create budget", exact: true }).click();
  await page.getByRole("button", { name: "Food", exact: true }).click();
  const rollover = page.getByRole("checkbox", { name: "Carry unused budget forward", exact: true });
  await expect.poll(() => rollover.boundingBox().then((box) => box.height)).toBeGreaterThanOrEqual(44);
});

test("updating the shell drops cached fonts and keeps saved accounts writable offline", async ({
  page,
  context,
  storageFault,
}) => {
  storageFault.previousWorker = true;
  await setup(page);
  await page.getByLabel("Opening balance (PHP)", { exact: true }).fill("1234.56");
  await page.getByRole("button", { name: "Save my account", exact: true }).click();
  await page.evaluate(async () => navigator.serviceWorker.ready);
  const oldCache = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cacheName = keys.find((key) => key === "kuwi-shell-before-font-removal");
    if (!cacheName) return null;
    const requests = await (await caches.open(cacheName)).keys();
    return requests.map((request) => new URL(request.url).pathname);
  });
  expect(oldCache).not.toBeNull();
  expect(oldCache).toContain("/fonts/Inter-variable.ttf");
  expect(oldCache).toContain("/fonts/Figtree-variable.ttf");

  storageFault.previousWorker = false;
  const updateState = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
    const installing = registration?.installing;
    if (installing) {
      await new Promise((resolve) => {
        if (installing.state === "installed" || installing.state === "redundant") return resolve();
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed" || installing.state === "redundant") resolve();
        });
      });
    }
    return { installing: installing?.state, waiting: registration?.waiting?.state };
  });
  expect(updateState.installing ?? updateState.waiting).toBe("installed");
  await page.close();
  page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const keys = await caches.keys();
    return keys.some((key) => key === "kuwi-shell-before-font-removal");
  })).toBe(false);
  const updatedCache = await page.evaluate(async () => {
    const key = (await caches.keys()).find((name) => name.startsWith("kuwi-shell-"));
    return key ? (await (await caches.open(key)).keys()).map((request) => new URL(request.url).pathname) : [];
  });
  expect(updatedCache.some((path) => path.endsWith("Inter-variable.ttf") || path.endsWith("Figtree-variable.ttf"))).toBe(false);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("button", { name: "View account Cash", exact: true })).toContainText("₱1,234.56");
  await nav.getByRole("button", { name: "Add transaction", exact: true }).click();
  await page.getByLabel("Expense amount", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Save expense", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Expense saved" })).toHaveText("Expense saved.");
});

test("Home exposes one level-one title and three level-two sections", async ({ page }) => {
  await fundedSetup(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", level: 1, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Net worth", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Spending details", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
});

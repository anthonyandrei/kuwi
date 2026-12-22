import { provider } from "./schema";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { assertLedgerOwner, requireLedgerOwner } from "./authorization";
import { deriveAccountBalance, deriveNetWorth, isValidDateOnly } from "./ledgerMath";

const currencies = ["PHP", "USD", "EUR", "GBP", "JPY", "TWD"] as const;
const accountTypes = ["debit", "assets", "credit"] as const;

const expenseCategorySeed = [
  ["food", "Food"],
  ["transport", "Transport"],
  ["phone", "Phone"],
  ["bills", "Bills"],
  ["shopping", "Shopping"],
  ["entertainment", "Fun"],
  ["health", "Health"],
  ["fees", "Fees"],
  ["other", "Other"],
] as const;

function assertAmount(value: number, allowZero: boolean, fieldName: string): void {
  if (!Number.isSafeInteger(value) || (allowZero ? value < 0 : value <= 0)) {
    throw new Error(`${fieldName} must be a valid amount.`);
  }
}

function requireTrimmed(value: string, fieldName: string, maxLength: number): string {
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new Error(`Enter a ${fieldName} using 1 to ${maxLength} characters.`);
  }
  return normalized;
}

export const getLedger = query({
  args: { fullHistory: v.optional(v.boolean()), spendingStart: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerId = await requireLedgerOwner(ctx.auth);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_id", (range) => range.eq("clerkId", ownerId))
      .unique();
    if (!profile) return null;

    const accountRows = await ctx.db
      .query("accounts")
      .withIndex("by_owner", (range) => range.eq("ownerId", ownerId))
      .collect();
    const categoryRows = await ctx.db
      .query("expenseCategories")
      .withIndex("by_owner_order", (range) => range.eq("ownerId", ownerId))
      .collect();

    const accountDetails = await Promise.all(accountRows.map(async (account) => {
      assertLedgerOwner(account.ownerId, ownerId);
      const [adjustments, expenses] = await Promise.all([
        ctx.db.query("accountAdjustments")
          .withIndex("by_account", (range) => range.eq("accountId", account._id))
          .collect(),
        ctx.db.query("expenses")
          .withIndex("by_account_date", (range) => range.eq("accountId", account._id))
          .collect(),
      ]);
      return {
        account,
        openingBalanceMinor: adjustments.reduce((total, adjustment) => total + adjustment.amountMinor, 0),
        expenses: expenses.filter((row) => !row.voided),
      };
    }));

    const categoriesById = new Map(categoryRows.map((category) => [category._id, category]));
    const accounts = accountDetails.map(({ account, openingBalanceMinor, expenses }) => {
      const balances = expenses.map((expense) => ({
        accountId: String(expense.accountId),
        amountMinor: expense.amountMinor,
        planned: expense.planned,
      }));
      const balanceAccount = {
        id: String(account._id),
        type: account.accountType,
        currencyCode: account.currencyCode,
        openingBalanceMinor,
      };
      return {
        id: account._id,
        name: account.name,
        provider: account.provider ?? null,
        accountType: account.accountType,
        currencyCode: account.currencyCode,
        creditLimitMinor: account.creditLimitMinor ?? null,
        openingBalanceMinor,
        balanceMinor: deriveAccountBalance(balanceAccount, balances),
        createdAt: account.createdAt,
      };
    });

    const expenses = accountDetails.flatMap(({ account, expenses: rows }) => rows.map((expense) => {
      assertLedgerOwner(account.ownerId, ownerId);
      const category = categoriesById.get(expense.categoryId);
      if (!category) throw new Error("An expense category could not be found.");
      assertLedgerOwner(category.ownerId, ownerId);
      return {
        id: expense._id,
        revision: expense.revision ?? 0,
        accountId: account._id,
        accountName: account.name,
        categoryId: category._id,
        categoryLabel: category.label,
        amountMinor: expense.amountMinor,
        date: expense.date,
        note: expense.note ?? "",
        createdAt: expense.createdAt,
      };
    })).sort((left, right) => right.date.localeCompare(left.date) || right.createdAt - left.createdAt).slice(0, args.fullHistory ? undefined : 100);

    const balanceAccounts = accountDetails.map(({ account, openingBalanceMinor }) => ({
      id: String(account._id),
      type: account.accountType,
      currencyCode: account.currencyCode,
      openingBalanceMinor,
    }));
    const balanceExpenses = accountDetails.flatMap(({ account, expenses }) => expenses.map((expense) => ({
      accountId: String(account._id),
      amountMinor: expense.amountMinor,
      planned: expense.planned,
    })));

    // The activity feed is capped. Sum the full balance inputs for the chart.
    const daily = new Map<string, number>();
    const start = args.spendingStart;
    if (start && isValidDateOnly(start)) {
      for (const { account, expenses } of accountDetails) {
        if (account.currencyCode !== profile.preferredCurrency) continue;
        for (const row of expenses) {
          if (row.planned || row.date < start) continue;
          const next = (daily.get(row.date) ?? 0) + row.amountMinor;
          if (!Number.isSafeInteger(next)) throw new Error("Spending exceeds the supported range.");
          daily.set(row.date, next);
        }
      }
    }

    return {
      daily: Object.fromEntries(daily),
      profile: {
        preferredName: profile.preferredName,
        preferredCurrency: profile.preferredCurrency,
      },
      accounts,
      netWorthByCurrency: deriveNetWorth(balanceAccounts, balanceExpenses),
      expenseCategories: categoryRows.map((category) => ({
        id: category._id,
        slug: category.slug,
        label: category.label,
      })),
      expenses,
    };
  },
});

export const completeSetup = mutation({
  args: {
    preferredName: v.string(),
    preferredCurrency: v.union(...currencies.map((currency) => v.literal(currency))),
    accountName: v.string(),
    provider: v.optional(provider),
    accountType: v.union(...accountTypes.map((type) => v.literal(type))),
    currencyCode: v.union(...currencies.map((currency) => v.literal(currency))),
    openingBalanceMinor: v.number(),
    creditLimitMinor: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireLedgerOwner(ctx.auth);
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_id", (range) => range.eq("clerkId", ownerId))
      .unique();
    if (existing) return { created: false };

    const preferredName = requireTrimmed(args.preferredName, "preferred name", 80);
    const accountName = requireTrimmed(args.accountName, "account name", 80);
    assertAmount(args.openingBalanceMinor, true, "Opening balance");
    if (args.accountType === "credit") {
      assertAmount(args.creditLimitMinor ?? 0, true, "Credit limit");
    }

    const now = Date.now();
    await ctx.db.insert("profiles", {
      clerkId: ownerId,
      preferredName,
      preferredCurrency: args.preferredCurrency,
      createdAt: now,
    });
    const accountId = await ctx.db.insert("accounts", {
      ownerId,
      name: accountName,
      ...(args.provider ? { provider: args.provider } : {}),
      accountType: args.accountType,
      currencyCode: args.currencyCode,
      ...(args.accountType === "credit" ? { creditLimitMinor: args.creditLimitMinor ?? 0 } : {}),
      createdAt: now,
    });
    if (args.openingBalanceMinor > 0) {
      await ctx.db.insert("accountAdjustments", {
        accountId,
        amountMinor: args.openingBalanceMinor,
        adjustmentType: "initial",
        createdAt: now,
      });
    }
    for (const [sortOrder, [slug, label]] of expenseCategorySeed.entries()) {
      await ctx.db.insert("expenseCategories", { ownerId, slug, label, sortOrder });
    }
    return { created: true };
  },
});

export const createAccount = mutation({
  args: {
    operationId: v.string(),
    name: v.string(),
    provider: v.optional(provider),
    accountType: v.union(...accountTypes.map((type) => v.literal(type))),
    currencyCode: v.union(...currencies.map((currency) => v.literal(currency))),
    openingBalanceMinor: v.number(),
    creditLimitMinor: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireLedgerOwner(ctx.auth);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_id", (range) => range.eq("clerkId", ownerId))
      .unique();
    if (!profile) throw new Error("Finish setup before adding an account.");

    const operationId = requireTrimmed(args.operationId, "operation ID", 120);
    const name = requireTrimmed(args.name, "account name", 80);
    assertAmount(args.openingBalanceMinor, true, "Opening balance");
    const creditLimitMinor = args.creditLimitMinor ?? 0;
    if (args.accountType === "credit") assertAmount(creditLimitMinor, true, "Credit limit");
    const requestFingerprint = JSON.stringify([
      name,
      args.accountType,
      args.currencyCode,
      args.openingBalanceMinor,
      args.accountType === "credit" ? creditLimitMinor : null,
      ...(args.provider ? [args.provider] : []),
    ]);
    const existing = await ctx.db
      .query("accountOperations")
      .withIndex("by_owner_operation", (range) => range.eq("ownerId", ownerId).eq("operationId", operationId))
      .unique();
    if (existing) {
      assertLedgerOwner(existing.ownerId, ownerId);
      if (existing.requestFingerprint !== requestFingerprint) {
        return { accountId: existing.accountId, replayed: true, conflict: true };
      }
      return { accountId: existing.accountId, replayed: true };
    }

    const now = Date.now();
    const accountId = await ctx.db.insert("accounts", {
      ownerId,
      name,
      ...(args.provider ? { provider: args.provider } : {}),
      accountType: args.accountType,
      currencyCode: args.currencyCode,
      ...(args.accountType === "credit" ? { creditLimitMinor } : {}),
      createdAt: now,
    });
    if (args.openingBalanceMinor > 0) {
      await ctx.db.insert("accountAdjustments", {
        accountId,
        amountMinor: args.openingBalanceMinor,
        adjustmentType: "initial",
        createdAt: now,
      });
    }
    await ctx.db.insert("accountOperations", {
      ownerId,
      operationId,
      requestFingerprint,
      accountId,
      createdAt: now,
    });
    return { accountId, replayed: false };
  },
});

export const createExpense = mutation({
  args: {
    operationId: v.string(),
    accountId: v.id("accounts"),
    categoryId: v.id("expenseCategories"),
    amountMinor: v.number(),
    date: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireLedgerOwner(ctx.auth);
    const operationId = requireTrimmed(args.operationId, "operation ID", 120);
    assertAmount(args.amountMinor, false, "Expense amount");
    if (!isValidDateOnly(args.date)) throw new Error("Choose a valid expense date.");
    const note = args.note?.trim() ?? "";
    if (note.length > 500) throw new Error("Expense notes are limited to 500 characters.");
    const requestFingerprint = JSON.stringify([
      args.accountId,
      args.categoryId,
      args.amountMinor,
      args.date,
      note,
    ]);
    const existing = await ctx.db
      .query("expenseOperations")
      .withIndex("by_owner_operation", (range) => range.eq("ownerId", ownerId).eq("operationId", operationId))
      .unique();
    if (existing) {
      assertLedgerOwner(existing.ownerId, ownerId);
      if (existing.requestFingerprint !== requestFingerprint) {
        return { expenseId: existing.expenseId, replayed: true, conflict: true };
      }
      return { expenseId: existing.expenseId, replayed: true };
    }

    const [account, category] = await Promise.all([
      ctx.db.get(args.accountId),
      ctx.db.get(args.categoryId),
    ]);
    if (!account) throw new Error("Choose an account in your ledger.");
    if (!category) throw new Error("Choose a category in your ledger.");
    assertLedgerOwner(account.ownerId, ownerId);
    assertLedgerOwner(category.ownerId, ownerId);

    const now = Date.now();
    const expenseId = await ctx.db.insert("expenses", {
      accountId: account._id,
      categoryId: category._id,
      amountMinor: args.amountMinor,
      date: args.date,
      ...(note ? { note } : {}),
      planned: false,
      createdAt: now,
    });
    await ctx.db.insert("expenseOperations", {
      ownerId,
      operationId,
      requestFingerprint,
      expenseId,
      createdAt: now,
    });
    return { expenseId, replayed: false };
  },
});

// Retain the original operation receipt even when its posting is corrected or undone.
export const reviseExpense = mutation({
  args: {
    expenseId: v.id("expenses"),
    revision: v.number(),
    change: v.union(v.literal("undo"), v.object({
      accountId: v.id("accounts"),
      categoryId: v.id("expenseCategories"),
      amountMinor: v.number(),
      date: v.string(),
      note: v.optional(v.string()),
    })),
  },
  handler: async (ctx, { expenseId, revision, change }) => {
    const owner = await requireLedgerOwner(ctx.auth);
    const row = await ctx.db.get(expenseId);
    if (!row) throw new Error("Expense unavailable.");
    const original = await ctx.db.get(row.accountId);
    if (!original) throw new Error("Account unavailable.");
    assertLedgerOwner(original.ownerId, owner);
    if (row.voided || row.planned || (row.revision ?? 0) !== revision) return false;
    if (change === "undo") {
      await ctx.db.patch("expenses", expenseId, { voided: true, revision: revision + 1 });
    } else {
      const account = await ctx.db.get(change.accountId);
      const category = await ctx.db.get(change.categoryId);
      if (!account || !category) throw new Error("Account or category unavailable.");
      assertLedgerOwner(account.ownerId, owner);
      assertLedgerOwner(category.ownerId, owner);
      assertAmount(change.amountMinor, false, "Expense amount");
      if (!isValidDateOnly(change.date) || (change.note?.length ?? 0) > 500) {
        throw new Error("Check the date and note.");
      }
      await ctx.db.patch("expenses", expenseId, {
        ...change, note: change.note?.trim() || undefined, revision: revision + 1,
      });
    }
    return true;
  },
});

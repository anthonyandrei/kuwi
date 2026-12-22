import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { convexModules } from "./convex-test.setup";

test("Convex function boundary requires sign-in for ledger reads and expense writes", async () => {
  const t = convexTest(schema, convexModules);
  const accountId = await t.run((ctx) => ctx.db.insert("accounts", {
    ownerId: "user-a",
    name: "Cash",
    accountType: "debit",
    currencyCode: "PHP",
    createdAt: 1,
  }));
  const categoryId = await t.run((ctx) => ctx.db.insert("expenseCategories", {
    ownerId: "user-a",
    slug: "food",
    label: "Food",
    sortOrder: 0,
  }));

  await expect(t.query(api.ledger.getLedger, {})).rejects.toThrow(/Sign in to access your ledger/);
  await expect(t.mutation(api.ledger.createExpense, {
    operationId: "unauthenticated-expense",
    accountId,
    categoryId,
    amountMinor: 100,
    date: "2026-01-02",
  })).rejects.toThrow(/Sign in to access your ledger/);
});

test("Convex function boundary rejects account and category references owned by another user", async () => {
  const t = convexTest(schema, convexModules);
  const refs = await t.run(async (ctx) => {
    await ctx.db.insert("profiles", {
      clerkId: "user-a",
      preferredName: "A",
      preferredCurrency: "PHP",
      createdAt: 1,
    });
    const accountA = await ctx.db.insert("accounts", {
      ownerId: "user-a",
      name: "Cash",
      accountType: "debit",
      currencyCode: "PHP",
      createdAt: 1,
    });
    const accountB = await ctx.db.insert("accounts", {
      ownerId: "user-b",
      name: "Other cash",
      accountType: "debit",
      currencyCode: "PHP",
      createdAt: 1,
    });
    const categoryA = await ctx.db.insert("expenseCategories", {
      ownerId: "user-a",
      slug: "food",
      label: "Food",
      sortOrder: 0,
    });
    const categoryB = await ctx.db.insert("expenseCategories", {
      ownerId: "user-b",
      slug: "other-food",
      label: "Other food",
      sortOrder: 0,
    });
    return { accountA, accountB, categoryA, categoryB };
  });
  const asUserA = t.withIdentity({ subject: "user-a" });

  await expect(asUserA.mutation(api.ledger.createExpense, {
    operationId: "foreign-account",
    accountId: refs.accountB,
    categoryId: refs.categoryA,
    amountMinor: 100,
    date: "2026-01-02",
  })).rejects.toThrow(/does not belong to this ledger/);
  await expect(asUserA.mutation(api.ledger.createExpense, {
    operationId: "foreign-category",
    accountId: refs.accountA,
    categoryId: refs.categoryB,
    amountMinor: 100,
    date: "2026-01-02",
  })).rejects.toThrow(/does not belong to this ledger/);

  const ledger = await asUserA.query(api.ledger.getLedger, {});
  expect(ledger?.accounts.map((account) => account.name)).toEqual(["Cash"]);
  expect(ledger?.expenseCategories.map((category) => category.label)).toEqual(["Food"]);
});

test("replaying one expense operation at the Convex boundary creates one record", async () => {
  const t = convexTest(schema, convexModules);
  const ids = await t.run(async (ctx) => {
    await ctx.db.insert("profiles", {
      clerkId: "user-a",
      preferredName: "A",
      preferredCurrency: "PHP",
      createdAt: 1,
    });
    const accountId = await ctx.db.insert("accounts", {
      ownerId: "user-a",
      name: "Cash",
      accountType: "debit",
      currencyCode: "PHP",
      createdAt: 1,
    });
    const categoryId = await ctx.db.insert("expenseCategories", {
      ownerId: "user-a",
      slug: "food",
      label: "Food",
      sortOrder: 0,
    });
    return { accountId, categoryId };
  });
  const asUserA = t.withIdentity({ subject: "user-a" });
  const request = {
    operationId: "lost-confirmation-expense",
    ...ids,
    amountMinor: 1234,
    date: "2026-01-02",
    note: "Coffee",
  };

  const first = await asUserA.mutation(api.ledger.createExpense, request);
  const replay = await asUserA.mutation(api.ledger.createExpense, request);
  const ledger = await asUserA.query(api.ledger.getLedger, {});

  expect(first.replayed).toBe(false);
  expect(replay.replayed).toBe(true);
  expect(replay.expenseId).toBe(first.expenseId);
  expect(ledger?.expenses).toHaveLength(1);
});

test("a custom name keeps its provider and daily totals include expenses beyond the feed", async () => {
  const t = convexTest(schema, convexModules);
  const user = t.withIdentity({subject:"owner"});
  await user.mutation(api.ledger.completeSetup, {
    preferredName:"A",preferredCurrency:"PHP",accountName:"Everyday",provider:"gcash",
    accountType:"debit",currencyCode:"PHP",openingBalanceMinor:100000,
  });
  const ledger = await user.query(api.ledger.getLedger,{});
  expect(ledger?.accounts[0]).toMatchObject({name:"Everyday",provider:"gcash"});
  await t.run(async ctx=>{
    for(let i=0;i<101;i++) await ctx.db.insert("expenses",{
      accountId:ledger!.accounts[0].id, categoryId:ledger!.expenseCategories[0].id,
      amountMinor:100,date:"2026-12-09",planned:false,createdAt:i
    });
  });
  const result = await user.query(api.ledger.getLedger,{spendingStart:"2026-12-06"});
  expect(result?.daily["2026-12-09"]).toBe(10100);
  expect(result?.expenses).toHaveLength(100);
  expect((await user.query(api.ledger.getLedger, { fullHistory: true }))?.expenses).toHaveLength(101);
});

test("edits move spending atomically, reject stale writes and keep undo safe on retry", async () => {
  const t = convexTest(schema, convexModules);
  const owner = t.withIdentity({ subject: "owner" });
  const other = t.withIdentity({ subject: "other" });
  const setup = {
    preferredName: "A", preferredCurrency: "PHP", accountName: "Cash",
    accountType: "debit", currencyCode: "PHP", openingBalanceMinor: 10000,
  } as const;
  for (const user of [owner, other]) await user.mutation(api.ledger.completeSetup, setup);
  const read = () => owner.query(api.ledger.getLedger, { spendingStart: "2026-12-01", fullHistory: true });
  const initial = (await read())!;
  const foreign = (await other.query(api.ledger.getLedger, {}))!;
  const account = {
    operationId: "wallet", name: "Wallet", accountType: "debit",
    currencyCode: "USD", openingBalanceMinor: 9000,
  } as const;
  const { accountId } = await owner.mutation(api.ledger.createAccount, account);
  expect(await owner.mutation(api.ledger.createAccount, { ...account, name: "Changed" }))
    .toMatchObject({ conflict: true, accountId });
  const entry = {
    accountId: initial.accounts[0].id, categoryId: initial.expenseCategories[0].id,
    amountMinor: 4500, date: "2026-12-09",
  };
  const create = { ...entry, operationId: "receipt" };
  const { expenseId } = await owner.mutation(api.ledger.createExpense, create);
  expect(await owner.mutation(api.ledger.createExpense, { ...create, amountMinor: 900 }))
    .toMatchObject({ conflict: true, expenseId });
  const edit = { expenseId, revision: 0, change: { ...entry, accountId, amountMinor: 500 } };
  await expect(other.mutation(api.ledger.reviseExpense, edit)).rejects.toThrow(/does not belong/);
  await expect(owner.mutation(api.ledger.reviseExpense, {
    ...edit, change: { ...entry, accountId: foreign.accounts[0].id },
  })).rejects.toThrow(/does not belong/);
  await expect(owner.mutation(api.ledger.reviseExpense, {
    ...edit, change: { ...entry, categoryId: foreign.expenseCategories[0].id },
  })).rejects.toThrow(/does not belong/);
  expect(await owner.mutation(api.ledger.reviseExpense, edit)).toBe(true);
  expect(await owner.mutation(api.ledger.reviseExpense, edit)).toBe(false);
  const moved = (await read())!;
  expect(moved.daily).toEqual({});
  expect(moved.accounts.map((a) => a.balanceMinor)).toEqual([10000, 8500]);
  expect(await owner.mutation(api.ledger.reviseExpense, { expenseId, revision: 1, change: "undo" })).toBe(true);
  expect(await owner.mutation(api.ledger.createExpense, create)).toMatchObject({ replayed: true });
  const undone = (await read())!;
  expect(undone.expenses).toHaveLength(0);
  expect(undone.accounts.map((a) => a.balanceMinor)).toEqual([10000, 9000]);
});

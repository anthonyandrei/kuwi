import test from "node:test";
import assert from "node:assert/strict";
import { deriveAccountBalance, deriveNetWorth, formatMinorUnits, isValidDateOnly, parseAmountToMinorUnits } from "../convex/ledgerMath.ts";
import { assertLedgerOwner, requireLedgerOwner } from "../convex/authorization.ts";

test("parses exact currency amounts into minor units", () => {
  assert.equal(parseAmountToMinorUnits("1234.56", "PHP"), 123456);
  assert.equal(parseAmountToMinorUnits("2500", "JPY"), 2500);
  assert.equal(parseAmountToMinorUnits("0.10", "USD"), 10);
});

test("rejects input that would need rounding or exceeds a currency precision", () => {
  assert.equal(parseAmountToMinorUnits("12.345", "PHP"), null);
  assert.equal(parseAmountToMinorUnits("1.0", "JPY"), null);
  assert.equal(parseAmountToMinorUnits("-1", "PHP"), null);
  assert.equal(parseAmountToMinorUnits("1e2", "PHP"), null);
  assert.equal(parseAmountToMinorUnits("90071992547409.92", "PHP"), null);
});

test("formats safe integer minor units without losing the final digits", () => {
  assert.equal(formatMinorUnits(123456, "PHP"), "₱1,234.56");
  assert.equal(formatMinorUnits(2500, "JPY"), "¥2,500");
  assert.equal(formatMinorUnits(-123456, "PHP"), "-₱1,234.56");
  assert.equal(formatMinorUnits(9007199254740991, "PHP"), "₱90,071,992,547,409.91");
});

test("accepts real calendar dates and rejects invalid expense dates", () => {
  assert.equal(isValidDateOnly("2024-02-29"), true);
  assert.equal(isValidDateOnly("2025-02-29"), false);
  assert.equal(isValidDateOnly("2025-04-31"), false);
  assert.equal(isValidDateOnly("2025-4-03"), false);
});

test("derives account balances and net worth without combining currencies", () => {
  const accounts = [
    { id: "cash", type: "debit", currencyCode: "PHP", openingBalanceMinor: 10_000 },
    { id: "assets", type: "assets", currencyCode: "PHP", openingBalanceMinor: 25_000 },
    { id: "card", type: "credit", currencyCode: "PHP", openingBalanceMinor: 4_000 },
    { id: "usd", type: "debit", currencyCode: "USD", openingBalanceMinor: 2_000 },
  ];
  const expenses = [
    { accountId: "cash", amountMinor: 1_500, planned: false },
    { accountId: "assets", amountMinor: 2_000, planned: true },
    { accountId: "card", amountMinor: 500, planned: false },
  ];

  assert.equal(deriveAccountBalance(accounts[0], expenses), 8_500);
  assert.equal(deriveAccountBalance(accounts[1], expenses), 25_000);
  assert.equal(deriveAccountBalance(accounts[2], expenses), 4_500);
  assert.deepEqual(deriveNetWorth(accounts, expenses), [
    { currencyCode: "PHP", amountMinor: 29_000 },
    { currencyCode: "USD", amountMinor: 2_000 },
  ]);
});

test("requires a signed-in owner and rejects another user's records", async () => {
  await assert.rejects(
    requireLedgerOwner({ getUserIdentity: async () => null }),
    /Sign in to access your ledger/,
  );
  assert.equal(
    await requireLedgerOwner({ getUserIdentity: async () => ({ subject: "user-a" }) }),
    "user-a",
  );
  assert.throws(() => assertLedgerOwner("user-b", "user-a"), /does not belong to this ledger/);
  assert.doesNotThrow(() => assertLedgerOwner("user-a", "user-a"));
});

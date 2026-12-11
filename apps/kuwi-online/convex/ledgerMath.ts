export const currencyPrecision = {
  PHP: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  JPY: 0,
  TWD: 2,
} as const;

export type CurrencyCode = keyof typeof currencyPrecision;
export type AccountType = "debit" | "assets" | "credit";

export type BalanceAccount = {
  id: string;
  type: AccountType;
  currencyCode: CurrencyCode;
  openingBalanceMinor: number;
};

export type BalanceExpense = {
  accountId: string;
  amountMinor: number;
  planned: boolean;
};

/** Parse an exact, nonnegative currency amount into its smallest unit. */
export function parseAmountToMinorUnits(
  value: string,
  currency: string,
): number | null {
  const precision = currencyPrecision[currency as CurrencyCode];
  if (precision === undefined) return null;

  const normalized = value.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!match) return null;

  const fraction = match[2] ?? "";
  if (fraction.length > precision) return null;

  const scale = 10 ** precision;
  const minor = Number(match[1]) * scale + Number(fraction.padEnd(precision, "0") || 0);
  return Number.isSafeInteger(minor) ? minor : null;
}

export function formatMinorUnits(minor: number, currency: CurrencyCode): string {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError("Currency amounts must be safe integer minor units.");
  }

  const precision = currencyPrecision[currency];
  const scale = 10n ** BigInt(precision);
  const amount = BigInt(Math.abs(minor));
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(precision, "0");
  const groupedWhole = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 }).format(whole);
  const currencyParts = new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).formatToParts(minor < 0 ? -1n : 0n);

  return currencyParts.map((part) => {
    if (part.type === "integer") return groupedWhole;
    if (part.type === "fraction") return fraction;
    return part.value;
  }).join("");
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function deriveAccountBalance(
  account: BalanceAccount,
  expenses: readonly BalanceExpense[],
): number {
  if (!Number.isSafeInteger(account.openingBalanceMinor)) {
    throw new RangeError("The account balance exceeds the supported amount range.");
  }
  const postedExpenseTotal = expenses.reduce((total, expense) => {
    if (expense.accountId !== account.id || expense.planned) return total;
    const nextTotal = total + expense.amountMinor;
    if (!Number.isSafeInteger(nextTotal)) {
      throw new RangeError("The account balance exceeds the supported amount range.");
    }
    return nextTotal;
  }, 0);
  const balance = account.type === "credit"
    ? account.openingBalanceMinor + postedExpenseTotal
    : account.openingBalanceMinor - postedExpenseTotal;
  if (!Number.isSafeInteger(balance)) {
    throw new RangeError("The account balance exceeds the supported amount range.");
  }
  return balance;
}

export function deriveNetWorth(
  accounts: readonly BalanceAccount[],
  expenses: readonly BalanceExpense[],
): Array<{ currencyCode: CurrencyCode; amountMinor: number }> {
  const totals = new Map<CurrencyCode, number>();
  for (const account of accounts) {
    const balance = deriveAccountBalance(account, expenses);
    const contribution = account.type === "credit" ? -balance : balance;
    const total = (totals.get(account.currencyCode) ?? 0) + contribution;
    if (!Number.isSafeInteger(total)) {
      throw new RangeError("Net worth exceeds the supported amount range.");
    }
    totals.set(account.currencyCode, total);
  }
  return [...totals]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currencyCode, amountMinor]) => ({ currencyCode, amountMinor }));
}

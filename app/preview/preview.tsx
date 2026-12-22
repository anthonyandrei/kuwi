"use client";

import { AccountEditor } from "@/components/account-editor";
import { useState } from "react";
import { Grove, type Ledger, type Expense } from "@/components/grove";
import { lastWeek } from "@/src/dates";
import { deriveAccountBalance, deriveNetWorth } from "@/src/ledger";

type Account = Ledger["accounts"][number];
type Category = Ledger["expenseCategories"][number];

function account(
  name: string,
  provider: Account["provider"],
  openingBalanceMinor: number,
  accountType: Account["accountType"] = "debit",
  currencyCode: Account["currencyCode"] = "PHP",
): Account {
  return {
    id: name as Account["id"],
    name,
    provider,
    currencyCode,
    accountType,
    openingBalanceMinor,
    balanceMinor: openingBalanceMinor,
    createdAt: 0,
    creditLimitMinor: accountType === "credit" ? 5000000 : null,
  };
}

const initialAccounts = [
  account("BPI Savings", "bpi", 3850000),
  account("GCash", "gcash", 674050),
  account("Cash", null, 235000),
  account("Metrobank Card", "metrobank", 325000, "credit"),
  account("Travel fund", "bpi", 82000, "debit", "USD"),
];
const categories: Category[] = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Phone",
  "Health",
  "Fees",
  "Fun",
  "Other",
].map((label) => ({ id: label as Category["id"], label, slug: label.toLowerCase() }));

function sample(today: string, accounts: Account[]): Expense[] {
  const days = lastWeek(today);
  return [
    {
      note: "Yardstick Coffee",
      amountMinor: 18500,
      accountId: accounts[1].id,
      categoryId: categories[0].id,
      date: today,
    },
    {
      note: "Grab",
      amountMinor: 24800,
      accountId: accounts[3].id,
      categoryId: categories[1].id,
      date: today,
    },
    {
      note: "Uniqlo",
      amountMinor: 99000,
      accountId: accounts[3].id,
      categoryId: categories[2].id,
      date: days[5],
    },
    {
      note: "Meralco",
      amountMinor: 142000,
      accountId: accounts[0].id,
      categoryId: categories[3].id,
      date: days[4],
    },
    {
      note: "Lunch",
      amountMinor: 31000,
      accountId: accounts[2].id,
      categoryId: categories[0].id,
      date: days[3],
    },
    {
      note: "Travel SIM",
      amountMinor: 1500,
      accountId: accounts[4].id,
      categoryId: categories[4].id,
      date: days[2],
    },
    {
      note: "Groceries",
      amountMinor: 82500,
      accountId: accounts[1].id,
      categoryId: categories[0].id,
      date: days[1],
    },
  ];
}

export function Preview({ today }: { today: string }) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [rows, setRows] = useState(() =>
    sample(today, accounts).map((entry, i) => ({
      ...entry,
      id: String(i) as Ledger["expenses"][number]["id"],
      revision: 0,
    })),
  );
  const posted = rows.map((row) => ({ ...row, planned: false }));
  const sources = accounts.map((a) => ({ ...a, type: a.accountType }));
  const daily: Record<string, number> = {};
  const expenses = rows
    .map((row, index) => {
      const source = accounts.find((a) => a.id === row.accountId)!;
      if (source.currencyCode === "PHP") daily[row.date] = (daily[row.date] ?? 0) + row.amountMinor;
      return {
        ...row,
        createdAt: rows.length - index,
        note: row.note ?? "",
        accountName: source.name,
        categoryLabel: categories.find((c) => c.id === row.categoryId)!.label,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  const ledger: Ledger = {
    profile: { preferredName: "Anthony", preferredCurrency: "PHP" },
    accounts: sources.map((a) => ({ ...a, balanceMinor: deriveAccountBalance(a, posted) })),
    netWorthByCurrency: deriveNetWorth(sources, posted),
    daily,
    expenses,
    expenseCategories: categories,
  };
  const budgets = [300000, 150000, 200000, 350000].map((limit, i) => ({
    label: categories[i].label,
    limit,
    spent: expenses.reduce(
      (sum, e) =>
        e.categoryId === categories[i].id &&
        e.date.slice(0, 7) === today.slice(0, 7) &&
        accounts.some((a) => a.id === e.accountId && a.currencyCode === "PHP")
          ? sum + e.amountMinor
          : sum,
      0,
    ),
  }));
  return (
    <main className="preview">
      <p>Development preview · Sample data only · Reload to reset</p>
      <Grove
        ledger={ledger}
        today={today}
        budgets={budgets}
        accountEditor={(onCreated) => (
          <AccountEditor
            busy={false}
            error=""
            defaultCurrency="PHP"
            onSubmit={async (values) => {
              const id = crypto.randomUUID() as Account["id"];
              setAccounts((previous) => [
                ...previous,
                {
                  ...account(
                    values.name,
                    values.provider ?? null,
                    values.openingBalanceMinor,
                    values.accountType,
                    values.currencyCode,
                  ),
                  id,
                  creditLimitMinor: values.creditLimitMinor ?? null,
                },
              ]);
              onCreated(id);
              return true;
            }}
          />
        )}
        save={async (entry) => {
          const receipt = { id: crypto.randomUUID() as Ledger["expenses"][number]["id"], revision: 0 };
          setRows((previous) => [{ ...entry, ...receipt }, ...previous]);
          return receipt;
        }}
        revise={async ({ id, revision }, change) => {
          if (!rows.some((row) => row.id === id && row.revision === revision)) return false;
          setRows((previous) =>
            change === "undo"
              ? previous.filter((row) => row.id !== id)
              : previous.map((row) => (row.id === id ? { ...change, id, revision: revision + 1 } : row)),
          );
          return true;
        }}
      />
    </main>
  );
}

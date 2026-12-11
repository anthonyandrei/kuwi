"use client";

import { SignedIn, SignedOut, UserButton, useUser } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { formatMinorUnits, parseAmountToMinorUnits, currencyPrecision, type AccountType, type CurrencyCode } from "@/src/ledger";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LedgerErrorBoundary } from "@/components/ledger-error-boundary";
import { clearPendingOperationId, getOrCreatePendingOperationId, type PendingOperationKind } from "@/src/pendingOperations";

type Ledger = NonNullable<FunctionReturnType<typeof api.ledger.getLedger>>;
type Account = Ledger["accounts"][number];

const currencyOptions: CurrencyCode[] = ["PHP", "USD", "EUR", "GBP", "JPY", "TWD"];
const accountTypes: Array<{ value: AccountType; label: string }> = [
  { value: "debit", label: "Debit" },
  { value: "assets", label: "Assets" },
  { value: "credit", label: "Credit" },
];
const inputClass = "bg-white";
const labelClass = "grid gap-2 text-sm font-semibold";

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function Welcome() {
  return (
    <section className="mx-auto mt-10 max-w-2xl rounded-3xl border border-input bg-background p-7 shadow-sm sm:p-10">
      <p className="text-sm font-semibold uppercase tracking-wide text-primary">Kuwi online</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Your ledger, wherever you sign in.</h1>
      <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
        Sign in to see your accounts and expenses on each device. New here? Set up a fresh ledger after you create an account.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button asChild><Link href="/sign-in">Sign in</Link></Button>
        <Button asChild variant="outline"><Link href="/sign-up">Create an account</Link></Button>
      </div>
    </section>
  );
}

export function OnlineLedgerApp() {
  return (
    <div className="min-h-screen pb-12">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="text-xl font-bold tracking-tight">Kuwi</Link>
        <SignedIn><UserButton /></SignedIn>
      </header>
      <SignedOut><Welcome /></SignedOut>
      <SignedIn>
        <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <LedgerErrorBoundary><LedgerWorkspace /></LedgerErrorBoundary>
        </main>
      </SignedIn>
    </div>
  );
}

function LedgerWorkspace() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { user } = useUser();
  const ledger = useQuery(api.ledger.getLedger, isAuthenticated ? {} : "skip");
  const completeSetup = useMutation(api.ledger.completeSetup);
  const addAccount = useMutation(api.ledger.createAccount);
  const createExpense = useMutation(api.ledger.createExpense);
  const [setupError, setSetupError] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [expenseError, setExpenseError] = useState("");
  const [expenseMessage, setExpenseMessage] = useState("");
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const expenseAttempt = useRef<string | null>(null);
  const accountAttempt = useRef<string | null>(null);

  function pendingOperationId(kind: PendingOperationKind, attempt: { current: string | null }): string {
    if (attempt.current) return attempt.current;
    const fallbackId = crypto.randomUUID();
    try {
      attempt.current = getOrCreatePendingOperationId(window.localStorage, user?.id ?? "signed-in", kind, () => fallbackId);
    } catch {
      attempt.current = fallbackId;
    }
    return attempt.current;
  }

  function resolvePendingOperation(kind: PendingOperationKind, attempt: { current: string | null }): void {
    const operationId = attempt.current;
    if (!operationId) return;
    try {
      clearPendingOperationId(window.localStorage, user?.id ?? "signed-in", kind, operationId);
    } catch {
      // Keep the in-memory save result usable when browser storage is unavailable.
    }
    attempt.current = null;
  }

  if (isLoading) {
    return <p className="mt-12 rounded-2xl bg-background p-6 text-sm text-muted-foreground" role="status">Connecting to your ledger…</p>;
  }

  if (!isAuthenticated) {
    return (
      <section className="mt-8 rounded-3xl border border-destructive/30 bg-background p-6" role="alert">
        <h1 className="text-xl font-semibold">Kuwi could not verify your sign-in</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Try again after checking your connection. If the problem continues, sign out and sign in again.</p>
        <Button className="mt-5" variant="outline" onClick={() => window.location.reload()}>Try again</Button>
      </section>
    );
  }

  if (ledger === undefined) {
    return <p className="mt-12 rounded-2xl bg-background p-6 text-sm text-muted-foreground" role="status">Connecting to your ledger…</p>;
  }

  if (ledger === null) {
    return (
      <SetupForm
        busy={setupBusy}
        error={setupError}
        onSubmit={async (values) => {
          setSetupBusy(true);
          setSetupError("");
          try {
            await completeSetup(values);
          } catch {
            setSetupError("Kuwi could not confirm setup. Check your connection and submit the same details again.");
          } finally {
            setSetupBusy(false);
          }
        }}
      />
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(19rem,0.85fr)]">
      <section className="grid content-start gap-5">
        <div className="rounded-3xl border border-input bg-background p-6 shadow-sm sm:p-8">
          <p className="text-sm font-medium text-muted-foreground">Welcome back</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{ledger.profile.preferredName}</h1>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {ledger.netWorthByCurrency.map(({ currencyCode, amountMinor }) => (
              <div key={currencyCode} className="rounded-2xl bg-[#e8f0e4] p-4">
                <p className="text-sm text-[#4d6956]">Net worth · {currencyCode}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMinorUnits(amountMinor, currencyCode)}</p>
              </div>
            ))}
            {ledger.netWorthByCurrency.length === 0 && <p className="text-sm text-muted-foreground">Add an account to see your net worth.</p>}
          </div>
        </div>

        <div className="rounded-3xl border border-input bg-background p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Accounts</h2>
              <p className="mt-1 text-sm text-muted-foreground">Balances update from saved ledger activity.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAccountForm((open) => !open)}>
              {showAccountForm ? "Close" : "Add account"}
            </Button>
          </div>

          {showAccountForm && (
            <AccountForm
              busy={accountBusy}
              error={accountError}
              defaultCurrency={ledger.profile.preferredCurrency}
              onSubmit={async (values) => {
                const operationId = pendingOperationId("account", accountAttempt);
                setAccountBusy(true);
                setAccountError("");
                try {
                  await addAccount({ ...values, operationId });
                  resolvePendingOperation("account", accountAttempt);
                  setShowAccountForm(false);
                } catch {
                  setAccountError("Kuwi could not confirm this account. Retry with the same details to check whether it saved.");
                } finally {
                  setAccountBusy(false);
                }
              }}
            />
          )}

          <ul className="mt-5 grid gap-3">
            {ledger.accounts.map((account) => <AccountCard key={account.id} account={account} />)}
          </ul>
        </div>
      </section>

      <section className="grid content-start gap-5">
        <ExpenseForm
          ledger={ledger}
          busy={expenseBusy}
          error={expenseError}
          message={expenseMessage}
          onSubmit={async (values) => {
            const operationId = pendingOperationId("expense", expenseAttempt);
            setExpenseBusy(true);
            setExpenseError("");
            setExpenseMessage("");
            try {
              await createExpense({ ...values, operationId });
              resolvePendingOperation("expense", expenseAttempt);
              setExpenseMessage("Expense saved to your ledger.");
              return true;
            } catch {
              setExpenseError("Kuwi could not confirm the save. Check your connection and retry with the same details.");
              return false;
            } finally {
              setExpenseBusy(false);
            }
          }}
        />

        <section className="rounded-3xl border border-input bg-background p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold">Recent expenses</h2>
          {ledger.expenses.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-muted-foreground">Saved expenses will appear here with their account and updated balance.</p>
          ) : (
            <ul className="mt-4 divide-y divide-input">
              {ledger.expenses.slice(0, 12).map((expense) => {
                const account = ledger.accounts.find((item) => item.id === expense.accountId);
                return (
                  <li key={expense.id} className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{expense.note || expense.categoryLabel}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{expense.categoryLabel} · {expense.accountName} · {expense.date}</p>
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums">
                      −{formatMinorUnits(expense.amountMinor, account?.currencyCode ?? ledger.profile.preferredCurrency)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>
    </div>
  );
}

function SetupForm({
  busy,
  error,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  onSubmit: (values: {
    preferredName: string;
    preferredCurrency: CurrencyCode;
    accountName: string;
    accountType: AccountType;
    currencyCode: CurrencyCode;
    openingBalanceMinor: number;
    creditLimitMinor?: number;
  }) => Promise<void>;
}) {
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>("PHP");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>("PHP");
  const [accountCurrencyTouched, setAccountCurrencyTouched] = useState(false);
  const [accountType, setAccountType] = useState<AccountType>("debit");
  const [validationError, setValidationError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const openingBalanceMinor = parseAmountToMinorUnits(String(data.get("openingBalance") ?? ""), currencyCode);
    const creditLimitMinor = parseAmountToMinorUnits(String(data.get("creditLimit") ?? "0"), currencyCode);
    if (openingBalanceMinor === null || (accountType === "credit" && creditLimitMinor === null)) {
      setValidationError("Use a whole amount for JPY and up to two decimals for the other currencies.");
      return;
    }
    setValidationError("");
    await onSubmit({
      preferredName: String(data.get("preferredName") ?? "").trim(),
      preferredCurrency,
      accountName: String(data.get("accountName") ?? "").trim(),
      accountType,
      currencyCode,
      openingBalanceMinor,
      ...(accountType === "credit" ? { creditLimitMinor: creditLimitMinor ?? 0 } : {}),
    });
  }

  return (
    <section className="mx-auto mt-3 w-full max-w-2xl rounded-3xl border border-input bg-background p-6 shadow-sm sm:p-9">
      <p className="text-sm font-semibold uppercase tracking-wide text-primary">First-time setup</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Start your ledger</h1>
      <p className="mt-2 leading-6 text-muted-foreground">Your new ledger will be linked to this sign-in and available on other devices.</p>
      <form className="mt-7 grid gap-5" onSubmit={submit}>
        <label className={labelClass} htmlFor="preferredName">Preferred name
          <Input id="preferredName" name="preferredName" autoComplete="given-name" maxLength={80} required className={inputClass} />
        </label>
        <label className={labelClass} htmlFor="preferredCurrency">Preferred currency
          <select id="preferredCurrency" value={preferredCurrency} onChange={(event) => {
            const nextCurrency = event.target.value as CurrencyCode;
            setPreferredCurrency(nextCurrency);
            if (!accountCurrencyTouched) setCurrencyCode(nextCurrency);
          }} className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
            {currencyOptions.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
          </select>
          <span className="font-normal text-muted-foreground">Used as the default currency for new accounts.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass} htmlFor="accountName">First account name
            <Input id="accountName" name="accountName" defaultValue="Cash" maxLength={80} required className={inputClass} />
          </label>
          <label className={labelClass} htmlFor="accountType">Account type
            <select id="accountType" value={accountType} onChange={(event) => setAccountType(event.target.value as AccountType)} className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
              {accountTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass} htmlFor="currencyCode">Account currency
            <select id="currencyCode" value={currencyCode} onChange={(event) => {
              setCurrencyCode(event.target.value as CurrencyCode);
              setAccountCurrencyTouched(true);
            }} className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
              {currencyOptions.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
            </select>
          </label>
          <label className={labelClass} htmlFor="openingBalance">{accountType === "credit" ? "Amount owed" : "Opening balance"}
            <Input id="openingBalance" name="openingBalance" inputMode="decimal" placeholder={currencyPrecision[currencyCode] ? "0.00" : "0"} defaultValue="0" required className={inputClass} />
          </label>
        </div>
        {accountType === "credit" && (
          <label className={labelClass} htmlFor="creditLimit">Credit limit
            <Input id="creditLimit" name="creditLimit" inputMode="decimal" placeholder="0.00" defaultValue="0" required className={inputClass} />
          </label>
        )}
        {(validationError || error) && <p className="text-sm text-destructive" role="alert">{validationError || error}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Saving setup…" : "Create ledger"}</Button>
      </form>
    </section>
  );
}

function AccountForm({
  busy,
  error,
  defaultCurrency,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  defaultCurrency: CurrencyCode;
  onSubmit: (values: {
    name: string;
    accountType: AccountType;
    currencyCode: CurrencyCode;
    openingBalanceMinor: number;
    creditLimitMinor?: number;
  }) => Promise<void>;
}) {
  const [accountType, setAccountType] = useState<AccountType>("debit");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(defaultCurrency);
  const [validationError, setValidationError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const openingBalanceMinor = parseAmountToMinorUnits(String(data.get("openingBalance") ?? ""), currencyCode);
    const creditLimitMinor = parseAmountToMinorUnits(String(data.get("creditLimit") ?? "0"), currencyCode);
    if (openingBalanceMinor === null || (accountType === "credit" && creditLimitMinor === null)) {
      setValidationError("Use a whole amount for JPY and up to two decimals for the other currencies.");
      return;
    }
    setValidationError("");
    await onSubmit({
      name: String(data.get("name") ?? "").trim(),
      accountType,
      currencyCode,
      openingBalanceMinor,
      ...(accountType === "credit" ? { creditLimitMinor: creditLimitMinor ?? 0 } : {}),
    });
  }

  return (
    <form className="mt-5 grid gap-4 rounded-2xl bg-[#f4f7f1] p-4 sm:grid-cols-2" onSubmit={submit}>
      <label className={labelClass} htmlFor="newAccountName">Account name
        <Input id="newAccountName" name="name" maxLength={80} required className={inputClass} />
      </label>
      <label className={labelClass} htmlFor="newAccountType">Account type
        <select id="newAccountType" value={accountType} onChange={(event) => setAccountType(event.target.value as AccountType)} className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
          {accountTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
      </label>
      <label className={labelClass} htmlFor="newAccountCurrency">Currency
        <select id="newAccountCurrency" value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value as CurrencyCode)} className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
          {currencyOptions.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
        </select>
      </label>
      <label className={labelClass} htmlFor="newOpeningBalance">{accountType === "credit" ? "Amount owed" : "Opening balance"}
        <Input id="newOpeningBalance" name="openingBalance" inputMode="decimal" defaultValue="0" required className={inputClass} />
      </label>
      {accountType === "credit" && <label className={labelClass} htmlFor="newCreditLimit">Credit limit
        <Input id="newCreditLimit" name="creditLimit" inputMode="decimal" defaultValue="0" required className={inputClass} />
      </label>}
      {(validationError || error) && <p className="text-sm text-destructive sm:col-span-2" role="alert">{validationError || error}</p>}
      <Button className="sm:col-span-2" type="submit" disabled={busy}>{busy ? "Saving account…" : "Save account"}</Button>
    </form>
  );
}

function AccountCard({ account }: { account: Account }) {
  return (
    <li className="flex items-center justify-between gap-4 rounded-2xl bg-[#f4f7f1] p-4">
      <div className="min-w-0">
        <p className="truncate font-semibold">{account.name}</p>
        <p className="mt-1 text-sm text-muted-foreground">{account.accountType} · {account.currencyCode}</p>
      </div>
      <p className="shrink-0 text-right text-lg font-semibold tabular-nums">{formatMinorUnits(account.balanceMinor, account.currencyCode)}</p>
    </li>
  );
}

function ExpenseForm({
  ledger,
  busy,
  error,
  message,
  onSubmit,
}: {
  ledger: Ledger;
  busy: boolean;
  error: string;
  message: string;
  onSubmit: (values: {
    accountId: Account["id"];
    categoryId: Ledger["expenseCategories"][number]["id"];
    amountMinor: number;
    date: string;
    note?: string;
  }) => Promise<boolean>;
}) {
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(String(ledger.accounts[0]?.id ?? ""));
  const [categoryId, setCategoryId] = useState(String(ledger.expenseCategories[0]?.id ?? ""));
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState("");
  const selectedAccount = ledger.accounts.find((account) => String(account.id) === accountId);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setDate(localDate()));
    return () => cancelAnimationFrame(frame);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAccount) {
      setValidationError("Choose an account before saving the expense.");
      return;
    }
    const amountMinor = parseAmountToMinorUnits(amount, selectedAccount.currencyCode);
    if (amountMinor === null || amountMinor <= 0) {
      setValidationError("Enter a valid amount in the selected account's currency.");
      return;
    }
    if (!date || date > localDate()) {
      setValidationError("Choose today or an earlier date for this expense.");
      return;
    }
    const category = ledger.expenseCategories.find((item) => String(item.id) === categoryId);
    if (!category) {
      setValidationError("Choose an expense category.");
      return;
    }
    const success = await onSubmit({
      accountId: selectedAccount.id,
      categoryId: category.id,
      amountMinor,
      date,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setValidationError("");
    if (success) {
      setAmount("");
      setDate(localDate());
      setNote("");
    }
  }

  return (
    <section className="rounded-3xl border border-input bg-background p-6 shadow-sm sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-primary">Daily tracking</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight">Log an expense</h2>
      {selectedAccount && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#e8f0e4] px-4 py-3">
          <div><p className="text-xs text-[#4d6956]">Pay from</p><p className="font-semibold">{selectedAccount.name}</p></div>
          <p className="text-sm font-medium tabular-nums">{formatMinorUnits(selectedAccount.balanceMinor, selectedAccount.currencyCode)}</p>
        </div>
      )}
      <form className="mt-5 grid gap-4" onSubmit={submit}>
        <label className={labelClass} htmlFor="expenseAmount">Amount
          <div className="relative">
            <span aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-[#4d6956]">{selectedAccount?.currencyCode ?? ""}</span>
            <Input id="expenseAmount" name="amount" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={selectedAccount && currencyPrecision[selectedAccount.currencyCode] === 0 ? "0" : "0.00"} required className={`h-16 rounded-2xl pl-16 text-2xl tabular-nums ${inputClass}`} />
          </div>
        </label>
        <label className={labelClass} htmlFor="expenseAccount">Account
          <select id="expenseAccount" value={accountId} onChange={(event) => setAccountId(event.target.value)} className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
            {ledger.accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currencyCode}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass} htmlFor="expenseCategory">Category
            <select id="expenseCategory" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="h-12 min-w-0 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring">
              {ledger.expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </select>
          </label>
          <label className={labelClass} htmlFor="expenseDate">Date
            <Input id="expenseDate" type="date" value={date} max={localDate()} onChange={(event) => setDate(event.target.value)} required className={inputClass} />
          </label>
        </div>
        <label className={labelClass} htmlFor="expenseNote">Note <span className="font-normal text-muted-foreground">(optional)</span>
          <Input id="expenseNote" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Add a note" className={inputClass} />
        </label>
        {(validationError || error) && <p className="text-sm text-destructive" role="alert">{validationError || error}</p>}
        {message && <p className="text-sm font-medium text-primary" role="status">{message}</p>}
        <Button type="submit" disabled={busy || ledger.accounts.length === 0 || ledger.expenseCategories.length === 0}>
          {busy ? "Saving…" : "Save expense"}
        </Button>
      </form>
    </section>
  );
}

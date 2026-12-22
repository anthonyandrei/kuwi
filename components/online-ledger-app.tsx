"use client";

import { Show, UserButton, useUser } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { dateKey, lastWeek } from "@/src/dates";
import { Grove, ProviderPicker, type Provider } from "./grove";
import {
  currencyPrecision,
  type AccountType,
  type CurrencyCode,
} from "@/src/ledger";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LedgerErrorBoundary } from "@/components/ledger-error-boundary";
import {
  clearPendingOperationId,
  getOrCreatePendingOperationId,
  type PendingOperationKind,
} from "@/src/pendingOperations";

import {
  AccountEditor,
  accountTypes,
  currencyOptions,
  labelClass,
  inputClass,
  useAccountAmounts,
} from "./account-editor";

function Welcome() {
  return (
    <section className="mx-auto mt-10 max-w-2xl rounded-3xl border border-input bg-background p-7 shadow-sm sm:p-10">
      <p className="welcome-koala" role="img" aria-label="Kuwi" />
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Your ledger, wherever you sign in.</h1>
      <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
        Sign in to see your accounts and expenses on each device. New here? Set up a fresh ledger after
        you create an account.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/sign-up">Create an account</Link>
        </Button>
      </div>
    </section>
  );
}

export function OnlineLedgerApp() {
  return (
    <div className="min-h-screen pb-12">
      <header className="mx-auto flex w-full max-w-[1480px] items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="text-xl font-bold tracking-tight">
          Kuwi
        </Link>
        <Show when="signed-in">
          <UserButton />
        </Show>
      </header>
      <Show when="signed-out">
        <Welcome />
      </Show>
      <Show when="signed-in">
        <main className="mx-auto w-full max-w-[1480px]">
          <LedgerErrorBoundary>
            <LedgerWorkspace />
          </LedgerErrorBoundary>
        </main>
      </Show>
    </div>
  );
}

function LedgerWorkspace() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { user } = useUser();
  const [today, setToday] = useState(() => dateKey());
  useEffect(() => {
    const timer = window.setInterval(() => setToday(dateKey()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const ledger = useQuery(
    api.ledger.getLedger,
    isAuthenticated ? { spendingStart: lastWeek(today)[0], fullHistory: true } : "skip",
  );
  const completeSetup = useMutation(api.ledger.completeSetup);
  const addAccount = useMutation(api.ledger.createAccount);
  const reviseExpense = useMutation(api.ledger.reviseExpense);
  const createExpense = useMutation(api.ledger.createExpense);
  const [setupError, setSetupError] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [expenseError, setExpenseError] = useState("");

  const [expenseBusy, setExpenseBusy] = useState(false);

  const expenseAttempt = useRef<string | null>(null);
  const accountAttempt = useRef<string | null>(null);

  function pendingOperationId(kind: PendingOperationKind, attempt: { current: string | null }): string {
    if (attempt.current) return attempt.current;
    const fallbackId = crypto.randomUUID();
    try {
      attempt.current = getOrCreatePendingOperationId(
        window.localStorage,
        user?.id ?? "signed-in",
        kind,
        () => fallbackId,
      );
    } catch {
      attempt.current = fallbackId;
    }
    return attempt.current;
  }

  function resolvePendingOperation(
    kind: PendingOperationKind,
    attempt: { current: string | null },
  ): void {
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
    return (
      <p className="mt-12 rounded-2xl bg-background p-6 text-sm text-muted-foreground" role="status">
        Connecting to your ledger…
      </p>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="mt-8 rounded-3xl border border-destructive/30 bg-background p-6" role="alert">
        <h1 className="text-xl font-semibold">Kuwi could not verify your sign-in</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Try again after checking your connection. If the problem continues, sign out and sign in again.
        </p>
        <Button className="mt-5" variant="outline" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </section>
    );
  }

  if (ledger === undefined) {
    return (
      <p className="mt-12 rounded-2xl bg-background p-6 text-sm text-muted-foreground" role="status">
        Connecting to your ledger…
      </p>
    );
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
            setSetupError(
              "Kuwi could not confirm setup. Check your connection and submit the same details again.",
            );
          } finally {
            setSetupBusy(false);
          }
        }}
      />
    );
  }

  return (
    <Grove
      ledger={ledger}
      today={today}
      busy={expenseBusy}
      error={expenseError}
      accountEditor={(onCreated) => (
        <AccountEditor
          busy={accountBusy}
          error={accountError}
          defaultCurrency={ledger.profile.preferredCurrency}
          onSubmit={async (values) => {
            const operationId = pendingOperationId("account", accountAttempt);
            setAccountBusy(true);
            setAccountError("");
            try {
              const result = await addAccount({ ...values, operationId });
              resolvePendingOperation("account", accountAttempt);
              if (result.conflict) {
                const saved = ledger.accounts.find((a) => a.id === result.accountId);
                setAccountError(
                  `Your previous account was saved as ${saved?.name ?? "an account in Wallet"}. This draft is separate. Save again to add it.`,
                );
                return false;
              }
              onCreated(result.accountId);
              return true;
            } catch {
              setAccountError(
                "Kuwi could not confirm this account. Retry with the same details to check whether it saved.",
              );
              return false;
            } finally {
              setAccountBusy(false);
            }
          }}
        />
      )}
      revise={async ({ id, revision }, change) => {
        setExpenseBusy(true);
        setExpenseError("");
        try {
          const updated = await reviseExpense({ expenseId: id, revision, change });
          if (!updated && change !== "undo") {
            setExpenseError(
              "This expense changed elsewhere. Cancel this edit and reopen it in Activity.",
            );
          }
          return updated;
        } catch {
          if (change !== "undo")
            setExpenseError("Couldn’t confirm changes. Check Activity before retrying.");
          return false;
        } finally {
          setExpenseBusy(false);
        }
      }}
      save={async (values) => {
        const operationId = pendingOperationId("expense", expenseAttempt);
        setExpenseBusy(true);
        setExpenseError("");
        try {
          const result = await createExpense({ ...values, operationId });
          resolvePendingOperation("expense", expenseAttempt);
          const saved = ledger.expenses.find((e) => e.id === result.expenseId);
          if (result.conflict || (result.replayed && (!saved || saved.revision > 0))) {
            const status = saved
              ? `was saved to ${saved.accountName} on ${saved.date}`
              : "was processed earlier";
            setExpenseError(
              `Your previous expense ${status}. Check Activity. Save again only to add a separate expense.`,
            );
            return null;
          }
          return { id: result.expenseId, revision: 0 };
        } catch {
          setExpenseError(
            "Kuwi could not confirm the save. Check your connection and retry with the same details.",
          );
          return null;
        } finally {
          setExpenseBusy(false);
        }
      }}
    />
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
    provider?: Provider;
  }) => Promise<void>;
}) {
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>("PHP");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>("PHP");
  const [accountCurrencyTouched, setAccountCurrencyTouched] = useState(false);
  const [provider, setProvider] = useState<Provider>();
  const [nameTouched, setNameTouched] = useState(false);
  const [nickname, setNickname] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("debit");
  const amounts = useAccountAmounts(accountType, currencyCode);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = amounts.validate(event.currentTarget);
    if (!values) return;
    await onSubmit({
      preferredName: String(data.get("preferredName") ?? "").trim(),
      preferredCurrency,
      accountName: String(data.get("accountName") ?? "").trim(),
      accountType,
      currencyCode,
      ...values,
      ...(provider ? { provider } : {}),
    });
  }

  return (
    <section className="mx-auto mt-3 w-full max-w-2xl rounded-3xl border border-input bg-background p-6 shadow-sm sm:p-9">
      <div className="welcome-koala" role="img" aria-label="Kuwi with a golden satchel" />
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Start your ledger</h1>
      <p className="mt-2 leading-6 text-muted-foreground">
        Your new ledger will be linked to this sign-in and available on other devices.
      </p>
      <form className="mt-7 grid gap-5" onSubmit={submit}>
        <label className={labelClass} htmlFor="preferredName">
          Preferred name
          <Input
            id="preferredName"
            name="preferredName"
            autoComplete="given-name"
            maxLength={80}
            required
            className={inputClass}
          />
        </label>
        <label className={labelClass} htmlFor="preferredCurrency">
          Preferred currency
          <select
            id="preferredCurrency"
            value={preferredCurrency}
            onChange={(event) => {
              const nextCurrency = event.target.value as CurrencyCode;
              setPreferredCurrency(nextCurrency);
              if (!accountCurrencyTouched && !provider) setCurrencyCode(nextCurrency);
            }}
            className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring"
          >
            {currencyOptions.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
          <span className="font-normal text-muted-foreground">
            Home counts spending in this currency only. New accounts use it by default.
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <ProviderPicker
            selected={provider}
            onChoose={(key, name) => {
              setProvider(key);
              if (!nameTouched) setNickname(name);
              if (!accountCurrencyTouched) setCurrencyCode(key ? "PHP" : preferredCurrency);
            }}
          />
          <label className={labelClass} htmlFor="accountName">
            First account name
            <Input
              value={nickname}
              onChange={(event) => {
                setNameTouched(true);
                setNickname(event.target.value);
              }}
              id="accountName"
              name="accountName"
              maxLength={80}
              required
              className={inputClass}
            />
          </label>
          <label className={labelClass} htmlFor="accountType">
            Account type
            <select
              id="accountType"
              value={accountType}
              onChange={(event) => setAccountType(event.target.value as AccountType)}
              className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring"
            >
              {accountTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass} htmlFor="currencyCode">
            Account currency
            <select
              id="currencyCode"
              value={currencyCode}
              onChange={(event) => {
                setCurrencyCode(event.target.value as CurrencyCode);
                setAccountCurrencyTouched(true);
              }}
              className="h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring"
            >
              {currencyOptions.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass} htmlFor="openingBalance">
            {accountType === "credit" ? "Amount owed" : "Opening balance"}
            <Input
              id="openingBalance"
              name="openingBalance"
              inputMode="decimal"
              placeholder={currencyPrecision[currencyCode] ? "0.00" : "0"}
              value={amounts.opening}
              onChange={(event) => amounts.setOpening(event.target.value)}
              aria-invalid={amounts.openingError ? true : undefined}
              aria-describedby={amounts.openingError ? "openingBalance-error" : undefined}
              required
              className={inputClass}
            />
            {amounts.openingError && (
              <span id="openingBalance-error" className="text-sm text-destructive" role="alert">
                {amounts.openingError}
              </span>
            )}
          </label>
        </div>
        {accountType === "credit" && (
          <label className={labelClass} htmlFor="creditLimit">
            Credit limit
            <Input
              id="creditLimit"
              name="creditLimit"
              inputMode="decimal"
              placeholder="0.00"
              value={amounts.creditLimit}
              onChange={(event) => amounts.setCreditLimit(event.target.value)}
              aria-invalid={amounts.limitError ? true : undefined}
              aria-describedby={amounts.limitError ? "creditLimit-error" : undefined}
              required
              className={inputClass}
            />
            {amounts.limitError && (
              <span id="creditLimit-error" className="text-sm text-destructive" role="alert">
                {amounts.limitError}
              </span>
            )}
          </label>
        )}
        {error && !amounts.openingError && !amounts.limitError && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving setup…" : "Create ledger"}
        </Button>
      </form>
    </section>
  );
}

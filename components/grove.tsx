"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { lastWeek } from "@/src/dates";
import { calculateExpense } from "@/src/calculator";
import { currencyPrecision, formatMinorUnits, type CurrencyCode } from "@/src/ledger";

export type Ledger = NonNullable<FunctionReturnType<typeof api.ledger.getLedger>>;
type Account = Ledger["accounts"][number];
export type Provider = NonNullable<Account["provider"]>;
export type Expense = Pick<
  Ledger["expenses"][number],
  "accountId" | "categoryId" | "amountMinor" | "date"
> & { note?: string };
const banks: Record<Provider, string> = {
  bpi: "BPI",
  gcash: "GCash",
  maya: "Maya",
  gotyme: "GoTyme Bank",
  rcbc: "RCBC",
  metrobank: "Metrobank",
};
function ProviderMark({ provider }: { provider: Provider }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const logo = new Image();
    logo.onerror = () => setFailed(true);
    const extension = provider === "gotyme" || provider === "metrobank" ? "ico" : "png";
    logo.src = `/grove/${provider}.${extension}`;
    return () => {
      logo.onerror = null;
    };
  }, [provider]);
  return (
    <span className="bank" data-bank={failed ? undefined : provider} aria-hidden="true">
      {failed ? banks[provider].slice(0, 2).toUpperCase() : null}
    </span>
  );
}

export function ProviderPicker({
  selected,
  onChoose,
}: {
  selected?: Provider;
  onChoose: (key: Provider | undefined, name: string) => void;
}) {
  const [query, search] = useState("");
  return (
    <div className="provider-picker sm:col-span-2">
      <label className="grid gap-2 text-sm font-semibold">
        Bank or e-wallet
        <input
          type="search"
          className="h-12 rounded-xl border border-input bg-white px-3"
          placeholder="Search providers"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="choices">
        {(Object.keys(banks) as Provider[])
          .filter((key) => banks[key].toLowerCase().includes(query.trim().toLowerCase()))
          .map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={selected === key}
              onClick={() => {
                onChoose(key, banks[key]);
                search("");
              }}
            >
              <ProviderMark provider={key} />
              {banks[key]}
            </button>
          ))}
        <button
          type="button"
          aria-pressed={!selected}
          onClick={() => {
            onChoose(undefined, "");
            search("");
          }}
        >
          Custom account
        </button>
      </div>
    </div>
  );
}

const paths = {
  Home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  Activity: "M4 5h16M4 12h16M4 19h10",
  Wallet: "M20 8H5a2 2 0 0 1 0-4h13v4M3 6v13a2 2 0 0 0 2 2h15V8M21 12h-6v5h6Z",
  Budgets: "M10 3a9 9 0 1 0 11 11H10ZM14 3v7h7a9 9 0 0 0-7-7Z",
  Hide: "M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  Show: "M3 3l18 18M3 10l-1 2q6 9 14 6M8 6q8-3 14 6l-2 3",
  Food: "M3 5h14v8a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 7h2a3 3 0 0 1 0 6h-2M3 22h15",
  Transport: "M4 12l2-7h12l2 7v7H4ZM4 12h16M7 16h1m8 0h1M6 19v2m12-2v2",
  Shopping: "M4 8h16l1 13H3ZM9 11V6a3 3 0 0 1 6 0v5",
  Bills: "M13 2 4 14h7l-1 8 10-13h-8Z",
  Add: "M12 4v16M4 12h16",
  Close: "M5 5l14 14M5 19 19 5",
};
function Icon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name as keyof typeof paths] ?? paths.Activity} />
    </svg>
  );
}

function Bank({ account }: { account: Account }) {
  return account.provider ? (
    <ProviderMark key={account.provider} provider={account.provider} />
  ) : (
    <span className="bank" aria-hidden="true">
      {account.name.slice(0, 1)}
    </span>
  );
}

function ExpenseValidation({ message }: { message: string }) {
  return (
    <p className="expense-validation" id="expense-validation">
      {message}
    </p>
  );
}

type Posting = Ledger["expenses"][number];
type Receipt = Pick<Posting, "id" | "revision">;

type Props = {
  ledger: Ledger;
  today: string;
  save: (entry: Expense) => Promise<Receipt | null>;
  revise: (receipt: Receipt, change: Expense | "undo") => Promise<boolean>;
  busy?: boolean;
  error?: string;
  accountEditor?: (onCreated: (id: Account["id"]) => void) => ReactNode;
  budgets?: { label: string; limit: number; spent: number }[];
};

export function Grove({ ledger, today, save, revise, busy, error, accountEditor, budgets }: Props) {
  const { accounts, expenses, profile, expenseCategories: categories } = ledger;
  const [light, setLight] = useState("day");
  useEffect(() => {
    const refresh = () => {
      const hour = new Date().getHours();
      setLight(hour < 5 || hour >= 19 ? "night" : hour >= 16 ? "sunset" : "day");
    };
    const initial = window.requestAnimationFrame(refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.cancelAnimationFrame(initial);
      window.clearInterval(timer);
    };
  }, []);
  const [view, setView] = useState("Home");
  const previousView = useRef("Home");
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [privateMode, hide] = useState(false);
  const [appearance, setAppearance] = useState("system");
  const [shortPhone, setShortPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px) and (max-height: 760px)");
    const sync = () => setShortPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const [mobileEntry, open] = useState(false);
  const previousMobileEntry = useRef(false);
  const addExpenseRef = useRef<HTMLButtonElement | null>(null);
  const amountRef = useRef<HTMLInputElement | null>(null);
  const accountRef = useRef<HTMLSelectElement | null>(null);
  const categoryRef = useRef<HTMLSelectElement | null>(null);
  const categoryChoicesRef = useRef<HTMLDivElement | null>(null);
  const dateRef = useRef<HTMLInputElement | null>(null);
  const [walletId, setWalletId] = useState<Account["id"] | undefined>();
  const walletAccount = accounts.find((a) => a.id === walletId) ?? accounts.at(-1);
  const [editing, setEditing] = useState<Posting | null>(null);
  const [showError, setShowError] = useState(false);
  const [undo, setUndo] = useState<Receipt | null>(null);
  const [currencyFilter, filterCurrency] = useState("");
  const [limit, setLimit] = useState(100);
  const [query, search] = useState("");
  const [filter, filterAccount] = useState<Account["id"] | "">("");
  const [categoryFilter, filterCategory] = useState("");
  const [day, filterDay] = useState("");
  const [message, notify] = useState("");
  const [pay, setPay] = useState(expenses[0]?.accountId ?? accounts[0]?.id);
  const [category, setCategory] = useState(expenses[0]?.categoryId ?? categories[0]?.id);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [validation, warn] = useState("");
  const [invalidField, setInvalidField] = useState<"amount" | "account" | "category" | "date" | null>(
    null,
  );
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    headingRef.current?.focus();
  }, [view]);
  useEffect(() => {
    if (previousMobileEntry.current === mobileEntry) return;
    previousMobileEntry.current = mobileEntry;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    if (mobileEntry) {
      amountRef.current?.focus();
      amountRef.current?.parentElement?.scrollTo(0, 0);
    } else addExpenseRef.current?.focus();
  }, [mobileEntry]);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error && !busy) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error, busy]);
  const source = accounts.find((a) => a.id === pay) ?? accounts[0];
  const currency = profile.preferredCurrency;
  const code = source?.currencyCode ?? currency;
  const value = calculateExpense(amount, code);
  const week = lastWeek(today);
  const totals = week.map((d) => ledger.daily[d] ?? 0);
  const cycleDate = new Date(today + "T12:00:00");
  const daysInMonth = new Date(cycleDate.getFullYear(), cycleDate.getMonth() + 1, 0).getDate();
  const elapsed = cycleDate.getDate() / daysInMonth;
  const weekly = totals.reduce((a, b) => a + b, 0);
  const money = (n: number, c: CurrencyCode) => (privateMode ? "••••••" : formatMinorUnits(n, c));
  const balance = (a: Account) =>
    money(a.accountType === "credit" ? -a.balanceMinor : a.balanceMinor, a.currencyCode);
  const entries = useMemo(() => {
    if (view !== "Activity") return [];
    const term = query.trim().toLowerCase();
    const matchingAccounts = currencyFilter
      ? new Set(accounts.filter((a) => a.currencyCode === currencyFilter).map((a) => a.id))
      : null;
    return expenses.filter(
      (e) =>
        (!filter || filter === e.accountId) &&
        (!matchingAccounts || matchingAccounts.has(e.accountId)) &&
        (!day || day === e.date) &&
        (!categoryFilter || categoryFilter === e.categoryId) &&
        (!term || [e.note, e.accountName, e.categoryLabel].join(" ").toLowerCase().includes(term)),
    );
  }, [view, query, currencyFilter, accounts, expenses, filter, day, categoryFilter]);
  const recent = useMemo(() => {
    const ids = new Set<Posting["categoryId"]>();
    for (const expense of expenses) {
      ids.add(expense.categoryId);
      if (ids.size === 4) return [...ids];
    }
    for (const category of categories) {
      ids.add(category.id);
      if (ids.size === 4) break;
    }
    return [...ids];
  }, [expenses, categories]);
  const sections = ["Home", "Activity", "Wallet", ...(budgets ? ["Budgets"] : [])];
  function go(next: string) {
    setView(next);
    if (next === "Wallet") setWalletId(pay);
    notify("");
    filterAccount("");
    filterCurrency("");
    setLimit(100);
    filterDay("");
    filterCategory("");
    search("");
  }
  const contextAccount = view === "Wallet" ? walletId : filter;
  const hasDraft = Boolean(amount || note || editing || date !== today);
  function chooseFilter(id: Account["id"] | "") {
    filterAccount(id);
    if (id && !hasDraft) setPay(id);
  }
  function selectAccount(a: Account) {
    go("Activity");
    chooseFilter(a.id);
  }
  function edit(row: Posting) {
    if (hasDraft && !window.confirm("Replace your current draft with this expense?")) return;
    const account = accounts.find((a) => a.id === row.accountId)!;
    reset();
    notify("");
    setEditing(row);
    setPay(row.accountId);
    setCategory(row.categoryId);
    setDate(row.date);
    setNote(row.note);
    const digits = currencyPrecision[account.currencyCode];
    const raw = String(row.amountMinor).padStart(digits + 1, "0");
    setAmount(digits ? raw.slice(0, -digits) + "." + raw.slice(-digits) : raw);
    if (window.matchMedia("(max-width: 1023px)").matches) open(true);
    else amountRef.current?.focus();
  }
  async function undoSave() {
    if (!undo || busy) return;
    const ok = await revise(undo, "undo");
    notify(ok ? "Expense undone" : "Couldn’t undo. Check the latest entry in Activity.");
    if (ok) setUndo(null);
  }
  function reset() {
    setEditing(null);
    setShowError(false);
    if (contextAccount) setPay(contextAccount);
    setAmount("");
    setNote("");
    setDate(today);
    warn("");
    setInvalidField(null);
  }
  function updateAmount(next: string) {
    setAmount(next);
    const nextValue = calculateExpense(next, code);
    if (invalidField === "amount" && nextValue !== null && nextValue > 0) {
      warn("");
      setInvalidField(null);
    }
  }
  function clearSelectionValidation(field: "account" | "category") {
    if (invalidField === field) {
      warn("");
      setInvalidField(null);
    }
  }
  function focusInvalidField(field: "amount" | "account" | "category" | "date") {
    window.requestAnimationFrame(() => {
      const target =
        field === "amount"
          ? amountRef.current
          : field === "account"
            ? accountRef.current
            : field === "category"
              ? (categoryRef.current ??
                categoryChoicesRef.current?.querySelector<HTMLButtonElement>("button") ??
                categoryChoicesRef.current)
              : dateRef.current;
      target?.scrollIntoView({ block: "center" });
      target?.focus();
    });
  }
  function key(k: string) {
    if (k === "C") updateAmount("");
    else if (k === "⌫") updateAmount(amount.slice(0, -1));
    else if (k === "=") {
      if (value === null) {
        warn("Check the calculation.");
        setInvalidField("amount");
        focusInvalidField("amount");
      } else
        updateAmount(
          (BigInt(value) / 10n ** BigInt(currencyPrecision[code])).toString() +
            (currencyPrecision[code] ? "." + String(value % 100).padStart(2, "0") : ""),
        );
    } else if (amount.length < 64) updateAmount(amount + k);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!amount.trim() || value === null || value <= 0) {
      warn("Enter a valid amount greater than zero.");
      setInvalidField("amount");
      focusInvalidField("amount");
      return;
    }
    if (!source) {
      warn("Choose an account before saving.");
      setInvalidField("account");
      focusInvalidField("account");
      return;
    }
    if (!category) {
      warn("Choose a category before saving.");
      setInvalidField("category");
      focusInvalidField("category");
      return;
    }
    if (!date || date > today) {
      warn("Choose a date today or earlier.");
      setInvalidField("date");
      focusInvalidField("date");
      return;
    }
    warn("");
    setInvalidField(null);
    notify("");
    if (
      contextAccount &&
      source.id !== contextAccount &&
      !window.confirm(`Save this expense to ${source.name} (${code}) instead of the selected account?`)
    )
      return;
    setShowError(true);
    const entry = {
      accountId: source.id,
      categoryId: category,
      amountMinor: value,
      date,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    if (editing) {
      if (!(await revise(editing, entry))) return;
      setUndo(null);
    } else {
      const receipt = await save(entry);
      if (!receipt) return;
      setUndo(receipt);
    }
    reset();
    open(false);
    if (view === "Activity") {
      go("Activity");
      filterAccount(source.id);
      setPay(source.id);
    } else if (view === "Wallet") {
      setWalletId(source.id);
      setPay(source.id);
    }
    notify((editing ? "Expense updated · " : "Expense saved · ") + source.name);
    window.scrollTo(0, 0);
  }
  const keypad = (
    <div className="keys">
      {[
        "C",
        "/",
        "*",
        "⌫",
        "7",
        "8",
        "9",
        "-",
        "4",
        "5",
        "6",
        "+",
        "1",
        "2",
        "3",
        "=",
        "0",
        "00",
        ".",
      ].map((k) => (
        <button
          key={k}
          type="button"
          disabled={k === "." && !currencyPrecision[code]}
          onClick={() => key(k)}
        >
          {k === "*" ? "×" : k === "/" ? "÷" : k}
        </button>
      ))}
    </div>
  );
  const nav = (
    <nav aria-label="Main">
      {sections.map((n) => (
        <button key={n} aria-current={view === n ? "page" : undefined} onClick={() => go(n)}>
          <Icon name={n} />
          {n}
        </button>
      ))}
      <button
        className="mobile add"
        ref={addExpenseRef}
        aria-label="Add expense"
        type="button"
        onClick={() => {
          notify("");
          open(true);
        }}
      >
        <Icon name="Add" />
      </button>
    </nav>
  );
  const accountList = (items: Account[], selected?: Account) => (
    <div className="account-list">
      {items.map((a) => (
        <button
          key={a.id}
          data-selected={selected ? selected.id === a.id : undefined}
          data-provider={a.provider}
          onClick={() => selectAccount(a)}
        >
          <Bank account={a} />
          <span>
            {a.name}
            <small>
              {a.accountType} · {a.currencyCode}
            </small>
          </span>
          <b>{balance(a)}</b>
        </button>
      ))}
    </div>
  );
  const worth = ledger.netWorthByCurrency.map((t) => (
    <div key={t.currencyCode}>
      <small>Net worth · {t.currencyCode}</small>
      <strong>{money(t.amountMinor, t.currencyCode)}</strong>
    </div>
  ));
  function history(items: Ledger["expenses"]) {
    return items.length ? (
      items.map((e, i) => (
        <Fragment key={e.id}>
          {view === "Activity" && items[i - 1]?.date !== e.date && (
            <h2 className="activity-day">
              {e.date === today
                ? "Today"
                : new Date(e.date + "T12:00:00").toLocaleDateString("en-PH", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
            </h2>
          )}
          <details>
            <summary className="transaction">
              <span className="category" data-kind={e.categoryLabel}>
                <Icon name={e.categoryLabel} />
              </span>
              <span>
                {e.note || e.categoryLabel}
                <small>
                  {e.accountName} · {view === "Activity" ? e.categoryLabel : e.date}
                </small>
              </span>
              <b>
                −
                {money(
                  e.amountMinor,
                  accounts.find((a) => a.id === e.accountId)?.currencyCode ?? currency,
                )}
              </b>
            </summary>
            <p className="details">
              {e.categoryLabel} · {e.accountName} · {e.date}
              {e.note && (
                <>
                  <br />
                  {e.note}
                </>
              )}
            </p>
            <button type="button" className="text-action" disabled={busy} onClick={() => edit(e)}>
              Edit expense
            </button>
          </details>
        </Fragment>
      ))
    ) : (
      <p className="empty">
        {expenses.length ? "No matching expenses." : "Your first saved expense will appear here."}
      </p>
    );
  }
  const visibility = (
    <button
      className="privacy"
      aria-label={privateMode ? "Show balances" : "Hide balances"}
      onClick={() => hide(!privateMode)}
    >
      <Icon name={privateMode ? "Show" : "Hide"} />
    </button>
  );
  return (
    <div className="grove" data-theme={appearance} data-light={light} data-entry={mobileEntry}>
      <aside className="sidebar">
        <div className="wordmark">Kuwi</div>
        {nav}
        <div className="desktop">
          <div className="heading">
            <h2>Accounts</h2>
            <button onClick={() => go("Wallet")} aria-label="Open Wallet">
              <Icon name="Wallet" />
            </button>
          </div>
          {accountList(accounts)}
        </div>
      </aside>
      <section className="workspace">
        {message && (
          <p className="notice" role="status">
            {message}
            {undo && (
              <button type="button" disabled={busy} className="text-action" onClick={undoSave}>
                Undo
              </button>
            )}
          </p>
        )}
        {view !== "Home" && (
          <div className="heading">
            <h1 ref={headingRef} tabIndex={-1}>
              {view}
            </h1>
            {visibility}
          </div>
        )}
        <div hidden={view !== "Wallet"}>
          {accountEditor?.((id) => {
            setWalletId(id);
            if (!hasDraft) setPay(id);
          })}
        </div>
        {view === "Home" ? (
          <>
            <section className="landscape">
              <div className="heading">
                <h1 ref={headingRef} tabIndex={-1}>
                  Hi, {profile.preferredName}
                </h1>
                {visibility}
              </div>
              {worth}
            </section>
            <div className="mobile">{accountList(accounts)}</div>
            <div className="spending-container">
              <div className="spending">
                <div>
                  <small>Last 7 days · {currency}</small>
                  <strong>
                    {Number.isSafeInteger(weekly) ? money(weekly, currency) : "Out of range"}
                  </strong>
                </div>
                <div className="bars">
                  {week.map((d, i) => {
                    const chartDate = new Date(d + "T12:00:00Z");
                    const accessibleDate = chartDate.toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                      timeZone: "UTC",
                    });
                    const weekday = chartDate.toLocaleDateString("en", {
                      weekday: "short",
                      timeZone: "UTC",
                    });
                    return (
                      <button
                        key={d}
                        aria-label={`${accessibleDate} · ${money(totals[i], currency)}`}
                        onClick={() => {
                          go("Activity");
                          filterDay(d);
                          filterCurrency(currency);
                        }}
                      >
                        <i
                          style={{
                            height: privateMode
                              ? 12
                              : Math.max(3, (48 * totals[i]) / Math.max(...totals, 1)),
                          }}
                        />
                        <span className="weekday">{weekday}</span>
                        <span className="weekday-short">
                          {weekday[0]}<span>{weekday[1]}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="heading">
              <h2>Recent activity</h2>
              <button onClick={() => go("Activity")}>View all ›</button>
            </div>
            {history(expenses.slice(0, 5))}
          </>
        ) : (
          <>
            {view === "Wallet" && (
              <>
                <div className="summary">{worth}</div>
                {walletAccount && (
                  <div className="wallet-detail">
                    <label>
                      Account details
                      <select
                        value={walletAccount.id}
                        onChange={(event) => {
                          const id = event.target.value as Account["id"];
                          setWalletId(id);
                          if (!hasDraft) setPay(id);
                        }}
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} · {a.currencyCode}
                          </option>
                        ))}
                      </select>
                    </label>
                    <dl>
                      <dt>
                        {walletAccount.accountType === "credit" ? "Opening debt" : "Opening balance"}
                      </dt>
                      <dd>{money(walletAccount.openingBalanceMinor, walletAccount.currencyCode)}</dd>
                      {walletAccount.creditLimitMinor !== null && (
                        <>
                          <dt>Credit limit</dt>
                          <dd>{money(walletAccount.creditLimitMinor, walletAccount.currencyCode)}</dd>
                        </>
                      )}
                    </dl>
                    {accountList(accounts, walletAccount)}
                    <button className="desktop text-action" onClick={() => selectAccount(walletAccount)}>
                      View activity
                    </button>
                  </div>
                )}
              </>
            )}
            {view === "Activity" && (
              <>
                <small>Search all expenses</small>
                <input
                  className="search"
                  type="search"
                  aria-label="Search activity"
                  placeholder="Search expenses"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="filters">
                  <select
                    aria-label="Filter account"
                    value={filter}
                    onChange={(e) => chooseFilter(e.target.value as Account["id"] | "")}
                  >
                    <option value="">All accounts</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter category"
                    value={categoryFilter}
                    onChange={(e) => filterCategory(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter currency"
                    value={currencyFilter}
                    onChange={(e) => filterCurrency(e.target.value)}
                  >
                    <option value="">All currencies</option>
                    {ledger.netWorthByCurrency.map(({ currencyCode }) => (
                      <option key={currencyCode}>{currencyCode}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    aria-label="Filter date"
                    value={day}
                    onChange={(e) => filterDay(e.target.value)}
                  />
                </div>
                {history(entries.slice(0, limit))}
                {entries.length > limit && (
                  <button className="text-action" onClick={() => setLimit(limit + 100)}>
                    Show older expenses ({entries.length - limit} more)
                  </button>
                )}
              </>
            )}
            {view === "Budgets" && (
              <p>
                The line marks today, day {cycleDate.getDate()} of {daysInMonth} this month.
              </p>
            )}
            {view === "Budgets" &&
              budgets?.map((b) => (
                <div key={b.label} className="budget">
                  <div className="heading">
                    <h2>{b.label}</h2>
                    <b>
                      {money(Math.abs(b.limit - b.spent), currency)}{" "}
                      {b.spent > b.limit ? "over" : "left"}
                    </b>
                  </div>
                  <div className="meter">
                    <progress max={b.limit} value={privateMode ? 0 : b.spent} aria-label={b.label} />
                    <i style={{ left: elapsed * 100 + "%" }} />
                  </div>
                  <small>
                    {money(b.spent, currency)} of {money(b.limit, currency)}
                  </small>
                </div>
              ))}
          </>
        )}
        <label className="theme">
          Appearance
          <select value={appearance} onChange={(e) => setAppearance(e.target.value)}>
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </section>
      <form
        className="entry"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (mobileEntry && event.key === "Escape" && !busy) open(false);
        }}
      >
        <fieldset disabled={busy}>
          <div className="entry-fields">
            <div className="heading">
              <h2>{editing ? "Edit expense" : "New expense"}</h2>
              <button type="button" className={editing ? "" : "desktop"} onClick={reset}>
                {editing ? "Cancel edit" : "Reset"}
              </button>
              <button type="button" className="mobile" aria-label="Close" onClick={() => open(false)}>
                <Icon name="Close" />
              </button>
            </div>
            <input
              className="expression"
              name="amount"
              aria-label="Amount or calculation"
              aria-invalid={invalidField === "amount" ? true : undefined}
              aria-describedby={invalidField === "amount" ? "expense-validation" : undefined}
              inputMode="none"
              maxLength={64}
              placeholder="Enter amount"
              ref={amountRef}
              value={amount}
              onChange={(e) => updateAmount(e.target.value)}
            />
            <output aria-live="polite">
              {amount && value === null ? "…" : formatMinorUnits(value ?? 0, code)} <small>{code}</small>
            </output>
            {validation && invalidField === "amount" && <ExpenseValidation message={validation} />}
            <label className="pay">
              {source && <Bank account={source} />}Pay from
              <select
                aria-label="Pay from"
                aria-invalid={invalidField === "account" ? true : undefined}
                aria-describedby={invalidField === "account" ? "expense-validation" : undefined}
                ref={accountRef}
                value={source?.id}
                onChange={(e) => {
                  const next = accounts[e.target.selectedIndex];
                  if (
                    next.currencyCode !== code &&
                    amount &&
                    !window.confirm("Clear this amount and switch to " + next.currencyCode + "?")
                  )
                    return;
                  if (next.currencyCode !== code) setAmount("");
                  setPay(next.id);
                  clearSelectionValidation("account");
                }}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.currencyCode}
                  </option>
                ))}
              </select>
            </label>
            {contextAccount && contextAccount !== source?.id && (
              <p className="account-warning" role="status">
                {view} shows {accounts.find((a) => a.id === contextAccount)?.name}. This expense uses{" "}
                {source?.name} ({code}).
              </p>
            )}
            {source && (
              <small>
                {source.accountType === "credit" ? "Owed" : "Balance"} {money(source.balanceMinor, code)}
              </small>
            )}
            {validation && invalidField === "account" && <ExpenseValidation message={validation} />}
            <div
              className="picks"
              role="group"
              aria-label="Recent categories"
              aria-describedby={invalidField === "category" ? "expense-validation" : undefined}
              tabIndex={-1}
              ref={categoryChoicesRef}
            >
              {recent
                .map((id) => categories.find((c) => c.id === id)!)
                .map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    aria-pressed={category === c.id}
                    aria-describedby={invalidField === "category" ? "expense-validation" : undefined}
                    onClick={() => {
                      setCategory(c.id);
                      clearSelectionValidation("category");
                    }}
                  >
                    <Icon name={c.label} />
                    {c.label}
                  </button>
                ))}
            </div>
            {shortPhone && keypad}
            {categories.length > 4 && (
              <label>
                Category
                <select
                  value={category}
                  aria-invalid={invalidField === "category" ? true : undefined}
                  aria-describedby={invalidField === "category" ? "expense-validation" : undefined}
                  ref={categoryRef}
                  onChange={(e) => {
                    setCategory(categories[e.target.selectedIndex].id);
                    clearSelectionValidation("category");
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {validation && invalidField === "category" && <ExpenseValidation message={validation} />}
            <div className="meta">
              <label>
                Date
                <input
                  type="date"
                  required
                  max={today}
                  aria-invalid={invalidField === "date" ? true : undefined}
                  aria-describedby={invalidField === "date" ? "expense-validation" : undefined}
                  ref={dateRef}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (invalidField === "date") {
                      warn("");
                      setInvalidField(null);
                    }
                  }}
                />
                {validation && invalidField === "date" && <ExpenseValidation message={validation} />}
              </label>
              <label>
                Note
                <input
                  placeholder="Optional"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </div>
            {!shortPhone && keypad}
            {showError && error && !validation && (
              <p ref={errorRef} className="expense-save-error" role="status">
                {error}
              </p>
            )}
          </div>
          <button disabled={busy} className="save" type="submit">
            {busy ? "Saving…" : editing ? "Save changes" : "Save expense"}
          </button>
        </fieldset>
      </form>
    </div>
  );
}

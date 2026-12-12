"use client";

import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from "react";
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
              <span className="bank" data-bank={key} />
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
  const key = account.provider;
  return (
    <span className="bank" data-bank={key} aria-hidden="true">
      {key ? null : account.name.slice(0, 1)}
    </span>
  );
}

type Props = {
  ledger: Ledger;
  today: string;
  save: (entry: Expense) => Promise<boolean>;
  busy?: boolean;
  error?: string;
  accountEditor?: ReactNode;
  budgets?: { label: string; limit: number; spent: number }[];
};

export function Grove({ ledger, today, save, busy, error, accountEditor, budgets }: Props) {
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
  const [privateMode, hide] = useState(false);
  const [appearance, setAppearance] = useState("system");
  const [mobileEntry, open] = useState(false);
  const [query, search] = useState("");
  const [filter, filterAccount] = useState("");
  const [categoryFilter, filterCategory] = useState("");
  const [day, filterDay] = useState("");
  const [message, notify] = useState("");
  const [pay, setPay] = useState(expenses[0]?.accountId ?? accounts[0]?.id);
  const [category, setCategory] = useState(expenses[0]?.categoryId ?? categories[0]?.id);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [validation, warn] = useState("");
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
  const entries = expenses.filter(
    (e) =>
      (!filter || filter === e.accountId) &&
      (!day || day === e.date) &&
      (!categoryFilter || categoryFilter === e.categoryId) &&
      [e.note, e.accountName, e.categoryLabel]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const recent = [
    ...new Set([...expenses.map((e) => e.categoryId), ...categories.map((c) => c.id)]),
  ].slice(0, 4);
  const sections = ["Home", "Activity", "Wallet", ...(budgets ? ["Budgets"] : [])];
  function go(next: string) {
    setView(next);
    notify("");
    filterAccount("");
    filterDay("");
    filterCategory("");
    search("");
  }
  function selectAccount(a: Account) {
    go("Activity");
    filterAccount(a.id);
  }
  function reset() {
    setAmount("");
    setNote("");
    setDate(today);
    warn("");
  }
  function key(k: string) {
    warn("");
    if (k === "C") setAmount("");
    else if (k === "⌫") setAmount(amount.slice(0, -1));
    else if (k === "=") {
      if (value === null) warn("Check the calculation.");
      else
        setAmount(
          (BigInt(value) / 10n ** BigInt(currencyPrecision[code])).toString() +
            (currencyPrecision[code] ? "." + String(value % 100).padStart(2, "0") : ""),
        );
    } else if (amount.length < 64) setAmount(amount + k);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!source || !category || !value || !date || date > today) {
      warn("Check the amount, account, category and date.");
      return;
    }
    warn("");
    notify("");
    if (
      await save({
        accountId: source.id,
        categoryId: category,
        amountMinor: value,
        date,
        ...(note.trim() ? { note: note.trim() } : {}),
      })
    ) {
      reset();
      open(false);
      notify("Expense saved · " + source.name);
    }
  }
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
        aria-label="Add expense"
        onClick={() => {
          notify("");
          open(true);
        }}
      >
        <Icon name="Add" />
      </button>
    </nav>
  );
  const list = (
    <div className="account-list">
      {accounts.map((a) => (
        <button key={a.id} data-provider={a.provider} onClick={() => selectAccount(a)}>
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
          {list}
        </div>
      </aside>
      <section className="workspace">
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
        {view === "Home" ? (
          <>
            <section className="landscape">
              <div className="heading">
                <h1>Hi, {profile.preferredName}</h1>
                {visibility}
              </div>
              {worth}
            </section>
            <div className="mobile">{list}</div>
            <div className="spending">
              <div>
                <small>Last 7 days · {currency}</small>
                <strong>
                  {Number.isSafeInteger(weekly) ? money(weekly, currency) : "Out of range"}
                </strong>
              </div>
              <div className="bars">
                {week.map((d, i) => (
                  <button
                    key={d}
                    aria-label={d + " " + money(totals[i], currency)}
                    onClick={() => {
                      go("Activity");
                      filterDay(d);
                    }}
                  >
                    <i
                      style={{
                        height: privateMode
                          ? 12
                          : Math.max(3, (48 * totals[i]) / Math.max(...totals, 1)),
                      }}
                    />
                    {new Date(d + "T12:00:00").toLocaleDateString("en", { weekday: "short" })}
                  </button>
                ))}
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
            <div className="heading">
              <h1>{view}</h1>
              {visibility}
            </div>
            {view === "Wallet" && (
              <>
                <div className="summary">{worth}</div>
                {list}
                {accountEditor}
              </>
            )}
            {view === "Activity" && (
              <>
                <small>Up to 100 recent expenses</small>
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
                    onChange={(e) => filterAccount(e.target.value)}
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
                  <input
                    type="date"
                    aria-label="Filter date"
                    value={day}
                    onChange={(e) => filterDay(e.target.value)}
                  />
                </div>
                {history(entries)}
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
      <form className="entry" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="heading">
            <h2>New expense</h2>
            <button type="button" className="desktop" onClick={reset}>
              Reset
            </button>
            <button type="button" className="mobile" aria-label="Close" onClick={() => open(false)}>
              <Icon name="Close" />
            </button>
          </div>
          <input
            className="expression"
            name="amount"
            aria-label="Amount or calculation"
            inputMode="none"
            maxLength={64}
            placeholder="Enter amount"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              warn("");
            }}
          />
          <output aria-live="polite">
            {amount && value === null ? "…" : formatMinorUnits(value ?? 0, code)} <small>{code}</small>
          </output>
          <label className="pay">
            {source && <Bank account={source} />}Pay from
            <select
              aria-label="Pay from"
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
              }}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.currencyCode}
                </option>
              ))}
            </select>
          </label>
          {source && (
            <small>
              {source.accountType === "credit" ? "Owed" : "Balance"} {money(source.balanceMinor, code)}
            </small>
          )}
          <div className="picks">
            {recent
              .map((id) => categories.find((c) => c.id === id)!)
              .map((c) => (
                <button
                  type="button"
                  key={c.id}
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  <Icon name={c.label} />
                  {c.label}
                </button>
              ))}
          </div>
          {categories.length > 4 && (
            <label>
              Category
              <select
                value={category}
                onChange={(e) => setCategory(categories[e.target.selectedIndex].id)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="meta">
            <label>
              Date
              <input
                type="date"
                required
                max={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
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
          {(validation || error) && <p role="alert">{validation || error}</p>}
          <button className="save" type="submit">
            {busy ? "Saving…" : "Save expense"}
          </button>
        </fieldset>
      </form>
    </div>
  );
}

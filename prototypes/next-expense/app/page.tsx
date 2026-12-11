"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  database, type CreateExpenseResult, type Setup, type TransactionLedger,
} from "../../../apps/kuwi/src/storage/client";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const fieldStyle = "h-12 rounded-xl border border-input bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-ring";
const labelStyle = "grid gap-2 text-sm font-semibold";

function today() {
  const date = new Date();
  return date.toLocaleDateString("sv-SE");
}

async function openLedger() {
  const setup = await database<Setup | null>("state") ?? await database<Setup>("complete", {
    name: "Kuwi prototype", account: "Cash", currency: "PHP", amountMinor: 250000,
    operationId: "next-prototype-setup",
  });
  return database<TransactionLedger>("ledger", { accountId: setup.account_id });
}

export default function ExpensePage() {
  const [ledger, setLedger] = useState<TransactionLedger>();
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    setDate(today());
    void openLedger().then(setLedger).catch((failure: Error) => setError(failure.message));
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          if (navigator.serviceWorker.controller) setOfflineReady(true);
          else navigator.serviceWorker.addEventListener("controllerchange", () => setOfflineReady(true), { once: true });
        })
        .catch(() => setMessage("Offline reopening is unavailable."));
    }
  }, []);

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ledger || saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const amount = String(fields.get("amount")).trim();
    if (!/^\d{1,8}([.,]\d{1,2})?$/.test(amount)) {
      setError("Enter a peso amount with up to two decimal places.");
      return;
    }
    const [whole, cents = ""] = amount.replace(",", ".").split(".");
    const amountMinor = Number(whole) * 100 + Number(cents.padEnd(2, "0"));
    if (amountMinor === 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    const expense = {
      accountId: ledger.account.id,
      categoryId: String(fields.get("category")),
      date: String(fields.get("date") || today()),
      note: String(fields.get("note")).trim(),
      amountMinor,
    };
    const key = JSON.stringify(expense);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await database<CreateExpenseResult>("createExpense", { ...expense, operationId: request.current.id });
      setLedger(result.ledger);
      form.reset();
      setDate(today());
      request.current = null;
      setMessage(`Saved ${peso.format(amountMinor / 100)} to ${result.ledger.account.name}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The expense could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const latest = ledger?.transactions.find(transaction => transaction.kind === "expense");
  return (
    <main className="expense-shell">
      <header className="flex items-center justify-between gap-3 py-3">
        <span className="text-xl font-bold tracking-tight">Kuwi</span>
        <span className="rounded-full bg-[#e4ecdf] px-3 py-2 text-xs font-medium text-[#385845]">Prototype · test data</span>
      </header>

      <section className="mt-3 rounded-3xl border border-input bg-background px-5 pt-6 pb-5 shadow-xs sm:px-7">
        <h1 className="text-3xl font-semibold tracking-tight">Log an expense</h1>
        <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#e8f0e4] px-4 py-3">
          <div><p className="text-xs text-[#4d6956]">Pay from</p><p className="font-semibold">Cash</p></div>
          <span className="text-sm font-medium tabular-nums">{peso.format((ledger?.account.balance_minor ?? 250000) / 100)}</span>
        </div>

        <form className="mt-5 grid gap-4" onSubmit={saveExpense}>
          <label className={labelStyle} htmlFor="amount">
            Amount
            <div className="relative">
              <span aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-[#4d6956]">₱</span>
              <Input id="amount" name="amount" inputMode="decimal" placeholder="0.00" required className="h-16 rounded-2xl bg-white pl-10 text-2xl tabular-nums md:text-2xl" />
            </div>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className={labelStyle} htmlFor="category">
              Category
              <select id="category" name="category" required className={fieldStyle}>
                {ledger ? ledger.expense_categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>) : <option>Food</option>}
              </select>
            </label>
            <label className={labelStyle} htmlFor="date">
              Date
              <Input id="date" name="date" type="date" value={date} onChange={event => setDate(event.target.value)} max={date ? today() : undefined} required className={fieldStyle} />
            </label>
          </div>

          <label className={labelStyle} htmlFor="note">
            Note <span className="sr-only">(optional)</span>
            <Input id="note" name="note" placeholder="Optional" className={fieldStyle} />
          </label>

          <Button type="submit" disabled={!ledger || saving} className="h-12 rounded-xl text-base">
            {saving ? "Saving…" : "Save expense"}
          </Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {message && <p role="status" className="text-sm text-primary">{message}</p>}
        </form>
      </section>

      <div className="mt-4 space-y-2 px-2 text-sm text-[#4d6956]">
        {latest && <p>Latest expense · {latest.note || latest.category_label} · {peso.format(latest.amount_minor / 100)}</p>}
        <p>{ledger && offlineReady ? "Ready to reopen offline" : "Saves to a local test ledger"}</p>
      </div>
    </main>
  );
}




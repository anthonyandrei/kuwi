"use client";
import { useState, type FormEvent } from "react";
import { parseAmountToMinorUnits, type CurrencyCode, type AccountType } from "@/src/ledger";
import { ProviderPicker, type Provider } from "./grove";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export const currencyOptions: CurrencyCode[] = ["PHP", "USD", "EUR", "GBP", "JPY", "TWD"];
export const accountTypes: Array<{ value: AccountType; label: string }> = [
  { value: "debit", label: "Debit" },
  { value: "assets", label: "Assets" },
  { value: "credit", label: "Credit" },
];
export const inputClass = "bg-white";
export const labelClass = "grid gap-2 text-sm font-semibold";

export function useAccountAmounts(accountType: AccountType, currency: CurrencyCode) {
  const [opening, setOpening] = useState("0");
  const [creditLimit, setCreditLimit] = useState("0");
  const [attempted, setAttempted] = useState(false);
  const openingBalanceMinor = parseAmountToMinorUnits(opening, currency);
  const creditLimitMinor = accountType === "credit" ? parseAmountToMinorUnits(creditLimit, currency) : 0;
  const hint = currency === "JPY"
    ? "Enter a whole number of zero or more."
    : "Enter zero or more with up to two decimal places.";
  const openingError = attempted && openingBalanceMinor === null;
  const limitError = attempted && creditLimitMinor === null;

  function validate(form: HTMLFormElement) {
    setAttempted(true);
    if (openingBalanceMinor === null || creditLimitMinor === null) {
      const field = openingBalanceMinor === null ? "openingBalance" : "creditLimit";
      form.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
      return null;
    }
    return { openingBalanceMinor, ...(accountType === "credit" ? { creditLimitMinor } : {}) };
  }

  function reset() {
    setOpening("0");
    setCreditLimit("0");
    setAttempted(false);
  }

  return {
    validate,
    reset,
    opening,
    setOpening,
    creditLimit,
    setCreditLimit,
    openingError: openingError ? `${accountType === "credit" ? "Amount owed" : "Opening balance"}: ${hint}` : "",
    limitError: limitError ? `Credit limit: ${hint}` : "",
  };
}

export function AccountEditor({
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
    provider?: Provider;
  }) => Promise<boolean>;
}) {
  const [shown, setShown] = useState(false);
  const [provider, setProvider] = useState<Provider>();
  const [nameTouched, setNameTouched] = useState(false);
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const [nickname, setNickname] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("debit");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(defaultCurrency);
  const amounts = useAccountAmounts(accountType, currencyCode);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = amounts.validate(event.currentTarget);
    if (!values) return;
    const saved = await onSubmit({
      name: String(data.get("name") ?? "").trim(),
      accountType,
      currencyCode,
      ...values,
      ...(provider ? { provider } : {}),
    });
    if (saved) clearDraft();
  }

  function clearDraft() {
    amounts.reset();
    setNameTouched(false);
    setCurrencyTouched(false);
    setShown(false);
    setProvider(undefined);
    setNickname("");
    setAccountType("debit");
    setCurrencyCode(defaultCurrency);
  }

  return (
    <div className="account-editor">
      <Button type="button" disabled={busy} onClick={() => setShown(!shown)}>
        {shown ? "Close" : "Add account"}
      </Button>
      {shown && (
        <form
          className="account-editor-form mt-5 grid gap-4 rounded-2xl p-4 sm:grid-cols-2"
          onSubmit={submit}
        >
          <ProviderPicker
            selected={provider}
            onChoose={(key, name) => {
              setProvider(key);
              if (!nameTouched) setNickname(name);
              if (!currencyTouched) setCurrencyCode(key ? "PHP" : defaultCurrency);
            }}
          />
          <label className={labelClass} htmlFor="newAccountName">
            Account name
            <Input
              value={nickname}
              onChange={(event) => {
                setNameTouched(true);
                setNickname(event.target.value);
              }}
              id="newAccountName"
              name="name"
              maxLength={80}
              required
              className={inputClass}
            />
          </label>
          <label className={labelClass} htmlFor="newAccountType">
            Account type
            <select
              id="newAccountType"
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
          <label className={labelClass} htmlFor="newAccountCurrency">
            Currency
            <select
              id="newAccountCurrency"
              value={currencyCode}
              onChange={(event) => {
                setCurrencyTouched(true);
                setCurrencyCode(event.target.value as CurrencyCode);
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
          <label className={labelClass} htmlFor="newOpeningBalance">
            {accountType === "credit" ? "Amount owed" : "Opening balance"}
            <Input
              id="newOpeningBalance"
              name="openingBalance"
              inputMode="decimal"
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
          {accountType === "credit" && (
            <label className={labelClass} htmlFor="newCreditLimit">
              Credit limit
              <Input
                id="newCreditLimit"
                name="creditLimit"
                inputMode="decimal"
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
            <p className="text-sm text-destructive sm:col-span-2" role="alert">
              {error}
            </p>
          )}
          <Button className="sm:col-span-2" type="submit" disabled={busy}>
            {busy ? "Saving account…" : "Save account"}
          </Button>
          <button
            type="button"
            className="text-action sm:col-span-2"
            disabled={busy}
            onClick={clearDraft}
          >
            Discard draft
          </button>
        </form>
      )}
    </div>
  );
}

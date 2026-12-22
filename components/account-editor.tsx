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
  const [opening, setOpening] = useState("0");
  const [creditLimit, setCreditLimit] = useState("0");
  const [nickname, setNickname] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("debit");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(defaultCurrency);
  const [validationError, setValidationError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const openingBalanceMinor = parseAmountToMinorUnits(
      String(data.get("openingBalance") ?? ""),
      currencyCode,
    );
    const creditLimitMinor = parseAmountToMinorUnits(
      String(data.get("creditLimit") ?? "0"),
      currencyCode,
    );
    if (openingBalanceMinor === null || (accountType === "credit" && creditLimitMinor === null)) {
      setValidationError("Use a whole amount for JPY and up to two decimals for the other currencies.");
      return;
    }
    setValidationError("");
    const saved = await onSubmit({
      name: String(data.get("name") ?? "").trim(),
      accountType,
      currencyCode,
      openingBalanceMinor,
      ...(provider ? { provider } : {}),
      ...(accountType === "credit" ? { creditLimitMinor: creditLimitMinor ?? 0 } : {}),
    });
    if (saved) clearDraft();
  }

  function clearDraft() {
    setOpening("0");
    setCreditLimit("0");
    setNameTouched(false);
    setCurrencyTouched(false);
    setValidationError("");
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
              value={opening}
              onChange={(event) => setOpening(event.target.value)}
              required
              className={inputClass}
            />
          </label>
          {accountType === "credit" && (
            <label className={labelClass} htmlFor="newCreditLimit">
              Credit limit
              <Input
                id="newCreditLimit"
                name="creditLimit"
                inputMode="decimal"
                value={creditLimit}
                onChange={(event) => setCreditLimit(event.target.value)}
                required
                className={inputClass}
              />
            </label>
          )}
          {(validationError || error) && (
            <p className="text-sm text-destructive sm:col-span-2" role="alert">
              {validationError || error}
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

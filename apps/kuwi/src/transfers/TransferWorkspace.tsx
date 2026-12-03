import { createElement, useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getLocalDate } from "../transactions/entry";
import type { Account, CreateTransferResult } from "../storage/client";
import { saveTransfer } from "./commands";
import {
  canonicalTransferRate,
  normalizeTransferInput,
  parseTransferAmount,
  parseTransferFee,
  parseTransferRate,
  rateFromReceivedAmount,
  receivedAmountFromRate,
  validateTransferDate,
} from "./entry";

const ink = "var(--kuwi-ink)";
const sage = "var(--kuwi-accent-button)";
const accentText = "var(--kuwi-accent-text)";
const transferDrafts = new Map<string, {
  fromAccountId: string; toAccountId: string; amount: string; receivedAmount: string;
  exchangeRate: string; conversionMode: "rate" | "received"; fee: string; note: string; date: string;
}>();

/** Discard every in-memory transfer draft after the ledger is replaced. */
export function clearTransferDrafts(): void {
  transferDrafts.clear();
}

/** Format a currency's integer minor units for the transfer form.
 * @param minor - Amount stored in the referenced currency's minor units.
 * @param currency - Currency code used for the localized symbol and formatting.
 * @param digits - Decimal places used by that currency.
 * @returns The localized amount.
 */
function formatMoney(minor: number, currency: string, digits: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(minor / 10 ** digits);
}

/** Render an offline transfer form and preserve one command ID across unchanged retries.
 * @param accounts - Local accounts with ledger-derived balances and currency precision.
 * @param initialAccount - Account selected before opening this workspace.
 * @param onBack - Return without changing the ledger.
 * @param backLabel - Name the workspace that opened the form.
 * @param onTransfer - Publish the atomic result and receipt after storage confirms the save.
 * @returns The transfer form with eligible destinations, conversion entry, and source fee; draft values survive same-session route changes.
 */
export function TransferWorkspace({
  accounts,
  initialAccount,
  onBack,
  backLabel,
  onTransfer,
  balancesHidden = false,
}: {
  accounts: Account[];
  initialAccount: Account;
  onBack: () => void;
  backLabel: string;
  onTransfer: (result: CreateTransferResult, receipt: string) => void;
  balancesHidden?: boolean;
}) {
  const draftKey = initialAccount.id;
  const savedDraft = transferDrafts.get(draftKey);
  const sources = accounts.filter((item) => ["debit", "credit"].includes(item.type));
  const [fromAccountId, setFromAccountId] = useState(savedDraft?.fromAccountId ?? initialAccount.id);
  const selectedSource = sources.find((item) => item.id === fromAccountId) ?? sources[0];
  const destinations = accounts.filter((item) =>
    item.id !== selectedSource?.id && item.type === "debit",
  );
  const [toAccountId, setToAccountId] = useState(savedDraft?.toAccountId ?? "");
  const selectedDestination = destinations.find((item) => item.id === toAccountId) ?? (destinations.length === 1 ? destinations[0] : undefined);
  const [amount, setAmount] = useState(savedDraft?.amount ?? "");
  const [receivedAmount, setReceivedAmount] = useState(savedDraft?.receivedAmount ?? "");
  const [exchangeRate, setExchangeRate] = useState(savedDraft?.exchangeRate ?? "1");
  const [conversionMode, setConversionMode] = useState<"rate" | "received">(savedDraft?.conversionMode ?? "rate");
  const [fee, setFee] = useState(savedDraft?.fee ?? "");
  const [note, setNote] = useState(savedDraft?.note ?? "");
  const [date, setDate] = useState(savedDraft?.date ?? getLocalDate());
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{
    field: "amount" | "fee" | "rate" | "received" | "date";
    message: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const operation = useRef<{ key: string; id: string } | null>(null);
  const sourceCurrency = selectedSource?.currency_code ?? initialAccount.currency_code;
  const sourceDigits = selectedSource?.decimal_places ?? initialAccount.decimal_places;
  const destinationCurrency = selectedDestination?.currency_code ?? sourceCurrency;
  const destinationDigits = selectedDestination?.decimal_places ?? sourceDigits;
  const sameCurrency = sourceCurrency === destinationCurrency;
  const sourceAmountMinor = parseTransferAmount(amount, sourceDigits);
  const enteredRate = parseTransferRate(exchangeRate);
  const enteredReceivedMinor = parseTransferAmount(receivedAmount, destinationDigits);
  const calculatedReceivedMinor = sameCurrency
    ? sourceAmountMinor
    : conversionMode === "rate" && sourceAmountMinor !== null && enteredRate !== null
      ? receivedAmountFromRate(sourceAmountMinor, sourceDigits, enteredRate, destinationDigits)
      : null;
  const receivedAmountMinor = sameCurrency
    ? sourceAmountMinor
    : conversionMode === "rate" ? calculatedReceivedMinor : enteredReceivedMinor;
  const effectiveRate = sameCurrency
    ? 1
    : conversionMode === "rate"
      ? enteredRate
      : sourceAmountMinor !== null && enteredReceivedMinor !== null
        ? rateFromReceivedAmount(sourceAmountMinor, sourceDigits, enteredReceivedMinor, destinationDigits)
        : null;
  const receivedText = sameCurrency
    ? amount
    : conversionMode === "rate" && calculatedReceivedMinor !== null
      ? minorText(calculatedReceivedMinor, destinationDigits)
      : receivedAmount;
  const feeMinorForSummary = parseTransferFee(fee, sourceDigits);
  const available = selectedSource
    ? selectedSource.type === "credit"
      ? Math.max(0, (selectedSource.credit_limit_minor ?? 0) - selectedSource.balance_minor)
      : Math.max(0, selectedSource.balance_minor)
    : 0;

  useEffect(() => {
    transferDrafts.set(draftKey, { fromAccountId, toAccountId, amount, receivedAmount, exchangeRate, conversionMode, fee, note, date });
  }, [draftKey, fromAccountId, toAccountId, amount, receivedAmount, exchangeRate, conversionMode, fee, note, date]);

  /** Format stored minor units for a decimal input without rounding.
   * @param minor - Amount in the selected currency's minor units.
   * @param digits - Decimal places used by the selected currency.
   * @returns A decimal string suitable for the received-amount field.
   */
  function minorText(minor: number, digits: number): string {
    const scale = 10 ** digits;
    const whole = Math.floor(minor / scale).toString();
    if (digits === 0) return whole;
    return `${whole}.${(minor % scale).toString().padStart(digits, "0")}`;
  }

  /** Strip unsupported rate characters while keeping all entered fractional digits.
   * @param value - Raw rate field text.
   * @returns Numeric text containing at most one decimal point.
   */
  function cleanRateInput(value: string): string {
    const pieces = value.replace(/[^\d.]/g, "").split(".");
    return pieces.length > 1 ? `${pieces[0] || "0"}.${pieces.slice(1).join("")}` : pieces[0];
  }

  /** Validate and submit one operation with a stable ID for identical retries.
   * @returns Resolves after showing validation/storage feedback or publishing a saved transfer.
   */
  async function submitTransfer() {
    if (!selectedSource || !selectedDestination) {
      setError("Add an eligible debit account to receive this transfer.");
      return;
    }
    const dateError = validateTransferDate(date);
    if (dateError) {
      setError("");
      setFieldError({ field: "date", message: dateError });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label="Transfer date"]')?.focus());
      return;
    }
    if (sourceAmountMinor === null) {
      const fraction = amount.replace(/,/g, "").split(".")[1] ?? "";
      const message = fraction.length > sourceDigits
        ? `Enter an amount with at most ${sourceDigits} decimal places.`
        : "Enter a transfer amount greater than zero.";
      setError("");
      setFieldError({ field: "amount", message });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label="Transfer amount"]')?.focus());
      return;
    }
    const feeMinor = parseTransferFee(fee, sourceDigits);
    if (feeMinor === null) {
      const message = `Enter a valid fee with at most ${sourceDigits} decimal places.`;
      setError("");
      setFieldError({ field: "fee", message });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label="Transfer fee (optional)"]')?.focus());
      return;
    }
    if (receivedAmountMinor === null || effectiveRate === null || effectiveRate <= 0) {
      const field = conversionMode === "rate" ? "rate" : "received";
      const message = "Enter a positive received amount and exchange rate.";
      setError("");
      setFieldError({ field, message });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>(conversionMode === "rate" ? '[aria-label="Exchange rate"]' : '[aria-label^="Amount received"]')?.focus());
      return;
    }
    setFieldError(null);
    const payload = {
      fromAccountId: selectedSource.id,
      toAccountId: selectedDestination.id,
      amountMinor: sourceAmountMinor,
      receivedAmountMinor,
      exchangeRate: canonicalTransferRate(effectiveRate),
      feeMinor,
      date,
      note: note.trim(),
    };
    const key = JSON.stringify(payload);
    if (operation.current?.key !== key)
      operation.current = { key, id: crypto.randomUUID() };
    setSaving(true);
    setError("");
    try {
      const result = await saveTransfer({ operationId: operation.current.id, ...payload });
      operation.current = null;
      transferDrafts.delete(draftKey);
      const sent = formatMoney(sourceAmountMinor, sourceCurrency, sourceDigits);
      const received = formatMoney(receivedAmountMinor, destinationCurrency, destinationDigits);
      const feeText = feeMinor ? ` Fee ${formatMoney(feeMinor, sourceCurrency, sourceDigits)} ${sourceCurrency}.` : " No fee.";
      const moved = sameCurrency
        ? `${sent} ${sourceCurrency} from ${selectedSource.name} to ${selectedDestination.name}.`
        : `${sent} ${sourceCurrency} from ${selectedSource.name}. ${selectedDestination.name} received ${received} ${destinationCurrency}.`;
      const balances = balancesHidden ? "" : result.accounts
        .filter(({ id }) => id === selectedSource.id || id === selectedDestination.id)
        .map((account) => ` ${account.name} balance is now ${formatMoney(account.balance_minor, account.currency_code, account.decimal_places)} ${account.currency_code}.`)
        .join("");
      onTransfer(result, `Transfer saved. ${moved}${feeText}${balances}`);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const selectStyle = {
    boxSizing: "border-box" as const,
    width: "100%",
    minHeight: 54,
    padding: 14,
    border: "1px solid var(--kuwi-border)",
    borderRadius: 14,
    fontSize: 17,
    color: ink,
    backgroundColor: "var(--kuwi-surface)",
  };
  const sourceSelect = createElement(
    "select",
    {
      "aria-label": "From account",
      value: selectedSource?.id ?? "",
      onChange: (event: { currentTarget: { value: string } }) => {
        const nextSource = sources.find(({ id }) => id === event.currentTarget.value);
        if (nextSource?.currency_code !== sourceCurrency) {
          setAmount("");
          setFee("");
        }
        setFromAccountId(event.currentTarget.value);
        setToAccountId("");
        setReceivedAmount("");
        setExchangeRate("1");
        setConversionMode("rate");
      },
      style: selectStyle,
    },
    ...sources.map((item) => createElement("option", { key: item.id, value: item.id }, item.name)),
  );
  const destinationSelect = createElement(
    "select",
    {
      "aria-label": "To account",
      value: selectedDestination?.id ?? "",
      onChange: (event: { currentTarget: { value: string } }) => {
        setToAccountId(event.currentTarget.value);
        setReceivedAmount("");
        setExchangeRate("1");
        setConversionMode("rate");
      },
      style: selectStyle,
    },
    createElement("option", { value: "", disabled: true }, "Choose an account"),
    ...destinations.map((item) => createElement("option", { key: item.id, value: item.id }, item.name)),
  );
  const sourceAmountLabel = sourceAmountMinor === null ? "Enter a valid source amount." :
    `Source amount: ${formatMoney(sourceAmountMinor, sourceCurrency, sourceDigits)}`;
  const receivedAmountLabel = receivedAmountMinor === null ? "Enter a rate or received amount." :
    `Received amount: ${formatMoney(receivedAmountMinor, destinationCurrency, destinationDigits)}`;
  const totalDeductionMinor = sourceAmountMinor !== null && feeMinorForSummary !== null
    ? sourceAmountMinor + feeMinorForSummary
    : null;

  return (
    <View style={styles.content}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>{backLabel}</Text>
      </Pressable>
      <Text accessibilityRole="header" nativeID="route-heading" style={styles.title}>Transfer between accounts</Text>
      {!sameCurrency ? <Text style={styles.copy}>Enter the exchange rate or the amount received.</Text> : null}
      {selectedSource ? (
        <View style={styles.available}>
          <Text style={styles.label}>{selectedSource.type === "credit" ? "Available credit" : "Available balance"}</Text>
          <Text accessibilityLabel={balancesHidden ? "Available amount hidden" : undefined} style={styles.balance}>
            {balancesHidden ? "••••••" : formatMoney(available, sourceCurrency, sourceDigits)}
          </Text>
        </View>
      ) : null}
      {!destinations.length ? (
        <Text style={styles.hint}>Add a debit account to receive this transfer.</Text>
      ) : null}
      <View nativeID="transfer-accounts" style={styles.fields}>
        <View style={styles.field}>
          <Text style={styles.label}>From account{selectedSource ? ` (${sourceCurrency})` : ""}</Text>
          {sourceSelect}
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>To account{selectedDestination ? ` (${destinationCurrency})` : ""}</Text>
          {destinationSelect}
        </View>
      </View>
      <Text style={styles.label}>Amount sent ({sourceCurrency})</Text>
      <TextInput
        accessibilityLabel="Transfer amount"
        accessibilityHint={fieldError?.field === "amount" ? fieldError.message : undefined}
        value={amount}
        onChangeText={(value) => { setAmount(normalizeTransferInput(value, sourceDigits)); if (fieldError?.field === "amount") setFieldError(null); }}
        keyboardType={sourceDigits === 0 ? "number-pad" : "decimal-pad"}
        placeholder="0"
        style={styles.input}
      />
      {fieldError?.field === "amount" ? <Text accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
      {!sameCurrency ? (
        <>
          <Text style={styles.label}>Exchange rate (1 {sourceCurrency} in {destinationCurrency})</Text>
          <TextInput
            accessibilityLabel="Exchange rate"
            accessibilityHint={fieldError?.field === "rate" ? fieldError.message : undefined}
            value={conversionMode === "rate" ? exchangeRate : effectiveRate?.toString() ?? ""}
            onChangeText={(value) => {
              setConversionMode("rate");
              setExchangeRate(cleanRateInput(value));
              if (fieldError?.field === "rate") setFieldError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="1"
            style={styles.input}
          />
          {fieldError?.field === "rate" ? <Text accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
          <Text style={styles.label}>Amount received ({destinationCurrency})</Text>
          <TextInput
            accessibilityLabel={`Amount received (${destinationCurrency})`}
            accessibilityHint={fieldError?.field === "received" ? fieldError.message : undefined}
            value={receivedText}
            onChangeText={(value) => {
              setConversionMode("received");
              setReceivedAmount(normalizeTransferInput(value, destinationDigits));
              if (fieldError?.field === "received") setFieldError(null);
            }}
            keyboardType={destinationDigits === 0 ? "number-pad" : "decimal-pad"}
            placeholder="0"
            style={styles.input}
          />
          {fieldError?.field === "received" ? <Text accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
        </>
      ) : null}
      <View accessibilityLabel="Transfer summary" style={styles.summary}>
        {selectedSource && selectedDestination ? <Text style={styles.label}>{selectedSource.name} to {selectedDestination.name}</Text> : null}
        <Text style={styles.summaryText}>{sourceAmountLabel}</Text>
        {!sameCurrency ? <Text style={styles.summaryText}>{receivedAmountLabel}</Text> : null}
        {!sameCurrency && effectiveRate !== null ? (
          <Text style={styles.summaryText}>Rate: 1 {sourceCurrency} = {effectiveRate.toString()} {destinationCurrency}</Text>
        ) : null}
        <Text style={styles.summaryText}>
          {feeMinorForSummary === 0 ? "No fee" : feeMinorForSummary === null ? "Enter a valid fee." : `Fee ${formatMoney(feeMinorForSummary, sourceCurrency, sourceDigits)} ${sourceCurrency}`}
        </Text>
        {feeMinorForSummary ? <Text style={styles.summaryText}>
          Total deducted {totalDeductionMinor === null ? "pending valid amount" : formatMoney(totalDeductionMinor, sourceCurrency, sourceDigits)}
        </Text> : null}
      </View>
      <Text style={styles.label}>Fee ({sourceCurrency}, optional)</Text>
      <TextInput
        accessibilityLabel="Transfer fee (optional)"
        accessibilityHint={fieldError?.field === "fee" ? fieldError.message : undefined}
        value={fee}
        onChangeText={(value) => { setFee(normalizeTransferInput(value, sourceDigits)); if (fieldError?.field === "fee") setFieldError(null); }}
        keyboardType={sourceDigits === 0 ? "number-pad" : "decimal-pad"}
        placeholder="0"
        style={styles.input}
      />
      {fieldError?.field === "fee" ? <Text accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
      <Text style={styles.label}>Date</Text>
      {createElement("input", {
        "aria-label": "Transfer date",
        "aria-describedby": fieldError?.field === "date" ? "transfer-date-error" : undefined,
        "aria-invalid": fieldError?.field === "date" ? "true" : undefined,
        type: "date",
        value: date,
        onChange: (event: { currentTarget: { value: string } }) => { setDate(event.currentTarget.value); if (fieldError?.field === "date") setFieldError(null); },
        style: selectStyle,
      })}
      {fieldError?.field === "date" ? <Text nativeID="transfer-date-error" accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
      <Text style={styles.label}>Note</Text>
      <TextInput
        accessibilityLabel="Transfer note"
        value={note}
        onChangeText={setNote}
        placeholder="Optional note"
        style={styles.input}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saving ? "Saving…" : "Save transfer"}
        accessibilityHint="Keyboard shortcut Control or Command plus Enter"
        nativeID="quick-entry-save"
        disabled={saving || !selectedDestination}
        onPress={() => void submitTransfer()}
        style={[styles.saveButton, (saving || !selectedDestination) && styles.disabled]}
      >
        <Text style={styles.saveText}>{saving ? "Saving…" : "Save transfer"}</Text>
        {!saving ? <Text nativeID="entry-keyboard-shortcut" style={styles.saveShortcut}>Ctrl or ⌘ + Enter</Text> : null}
      </Pressable>
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => {
        transferDrafts.delete(draftKey);
        setAmount("");
        setReceivedAmount("");
        setExchangeRate("1");
        setFee("");
        setNote("");
        setDate(getLocalDate());
        setError("");
        setFieldError(null);
        onBack();
      }} style={styles.back}>
        <Text style={styles.backText}>Cancel</Text>
      </Pressable>
      <Text style={styles.hint}>The transfer takes effect immediately, including for a future date. Fees are recorded as expenses in {sourceCurrency}.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  fields: { gap: 12 },
  field: { flex: 1, minWidth: 0, gap: 6 },
  back: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  backText: { color: accentText, fontSize: 15, fontWeight: "700" },
  title: { color: ink, fontFamily: "system-ui", fontSize: 28, lineHeight: 34, fontWeight: "800" },
  copy: { color: ink, fontSize: 16, lineHeight: 24 },
  label: { color: ink, fontSize: 15, fontWeight: "700" },
  input: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "var(--kuwi-input-border)",
    borderRadius: 14,
    fontSize: 17,
    color: ink,
    backgroundColor: "var(--kuwi-surface)",
  },
  saveButton: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: sage,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: "var(--kuwi-accent-on)", fontSize: 16, fontWeight: "700" },
  saveShortcut: { fontSize: 11, color: "var(--kuwi-accent-on)" },
  disabled: { opacity: 0.55 },
  hint: { color: "var(--kuwi-secondary-text)", fontSize: 13, lineHeight: 19 },
  error: { padding: 14, borderRadius: 12, color: "var(--kuwi-error-fg)", backgroundColor: "var(--kuwi-error-bg)" },
  available: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "var(--kuwi-divider)", gap: 6 },
  balance: { color: ink, fontSize: 26, fontWeight: "700" },
  summary: { gap: 8, borderRadius: 14, backgroundColor: "var(--kuwi-soft)", padding: 16 },
  summaryText: { color: ink, fontSize: 14, lineHeight: 20 },
});

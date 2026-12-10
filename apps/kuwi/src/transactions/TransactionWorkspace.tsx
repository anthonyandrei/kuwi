import { createElement, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { deleteTransaction, saveExpense, saveIncome, updateTransaction } from "./commands";
import Svg, { Path } from "react-native-svg";
import {
  getLocalDate,
  parseExpenseAmount,
  parseIncomeAmount,
  validateExpenseDate,
  validateIncomeDate,
} from "./entry";
import type { TransactionLedger, TransactionRecord } from "../storage/client";
import { BackButton, FormHeader } from "../ui/ScreenControls";
import { userFacingFailure } from "../ui/feedback";
import { useDialogFocus } from "../ui/dialogFocus";

const ink = "var(--kuwi-ink)";
const sage = "var(--kuwi-accent-button)";
const accentText = "var(--kuwi-accent-text)";
const transactionDrafts = new Map<string, { amount: string; note: string; date: string; categoryId: string; accountId: string }>();

/** Discard every in-memory transaction draft after the ledger is replaced. */
export function clearTransactionDrafts(): void {
  transactionDrafts.clear();
}

/**
 * Format an integer minor-unit amount using its account currency precision.
 * @param minor - Amount stored in minor units.
 * @param currency - ISO currency code for display.
 * @param digits - Decimal places used by the account currency.
 * @returns The localized currency string.
 */
function formatMoney(minor: number, currency: string, digits: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(minor / 10 ** digits);
}

/**
 * Render an expense or income form, or history with transfer, edit, delete, and planned-log actions.
 * @param mode - Entry type or history view to show.
 * @param ledger - Selected account, all account balances, canonical categories, transactions, and transfers.
 * @param onBack - Return to the selected account screen.
 * @param onLedgerChange - Publish the refreshed ledger after a successful mutation.
 * @param onSaved - Announce a new quick entry or a correction made from Activity.
 * @param editReturnLabel - When present, open the focused correction form with supporting details folded away.
 * @param onOpenTransfer - Open a transfer using the wallet selected in quick entry.
 * @param activeRoute - Current URL view used to reopen transaction editing after browser navigation.
 * @param activeTransactionId - Transaction selected by a `transaction-edit` URL.
 * @param balancesHidden - Whether account balance values should be masked in this workspace.
 * @param onNavigate - Push an edit or history location while retaining the selected account.
 * @returns The form or combined transaction history; new-form drafts remain available during same-session navigation.
 */
export function TransactionWorkspace({
  mode,
  ledger,
  quickEntry = false,
  onBack,
  onLedgerChange,
  onSaved,
  editReturnLabel,
  onOpenTransfer,
  onAccountChange,
  onModeChange,
  activeRoute,
  activeTransactionId,
  balancesHidden = false,
  historyBackLabel = "Back to account",
  onNavigate,
}: {
  mode: "expense" | "income" | "history";
  ledger: TransactionLedger;
  quickEntry?: boolean;
  onBack: () => void;
  onLedgerChange: (next: TransactionLedger) => void;
  onSaved?: (activityId: string, message: string) => void;
  editReturnLabel?: string;
  onOpenTransfer?: (accountId: string) => void;
  onAccountChange?: (accountId: string) => void;
  onModeChange?: (mode: "expense" | "income", accountId: string) => void;
  activeRoute?: string;
  activeTransactionId?: string;
  balancesHidden?: boolean;
  historyBackLabel?: string;
  onNavigate?: (view: string, accountId: string, transactionId?: string) => void;
}) {
  const [quickMode, setQuickMode] = useState<"expense" | "income">(mode === "income" ? "income" : "expense");
  const [historyFilter, setHistoryFilter] = useState<"all" | "posted" | "planned">("all");
  const activeMode = quickEntry ? quickMode : mode;
  const draftKey = `${ledger.account.id}:${quickEntry ? "quick-entry" : mode}`;
  const savedDraft = transactionDrafts.get(draftKey);
  const initialAccountId = useRef(ledger.account.id).current;
  const [amount, setAmount] = useState(savedDraft?.amount ?? "");
  const [note, setNote] = useState(savedDraft?.note ?? "");
  const [date, setDate] = useState(savedDraft?.date ?? getLocalDate());
  const [categoryId, setCategoryId] = useState(savedDraft?.categoryId ?? (activeMode === "expense" ? "other" : ""));
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{ field: "amount" | "date"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<TransactionRecord | null>(null);
  const [confirmingLog, setConfirmingLog] = useState<TransactionRecord | null>(null);
  const [loggingIncome, setLoggingIncome] = useState<TransactionRecord | null>(null);
  const [actualIncomeAmount, setActualIncomeAmount] = useState("");
  const [accountId, setAccountId] = useState(savedDraft?.accountId ?? ledger.account.id);
  const [quickPicker, setQuickPicker] = useState<"account" | "category" | "date" | null>(null);
  useDialogFocus(Boolean(quickPicker), "quick-transaction-picker-dialog", () => setQuickPicker(null));
  const [noteExpanded, setNoteExpanded] = useState(Boolean(savedDraft?.note));
  const operationAttempt = useRef<{
    key: string;
    operationId: string;
    planned?: boolean;
    plannedDate?: string;
  } | null>(null);
  const editTransactionRef = useRef<(transaction: TransactionRecord, navigate?: boolean) => void>(() => {});
  const { account } = ledger;
  const activeAccount = ledger.accounts.find((candidate) => candidate.id === accountId) ?? account;
  const currency = activeAccount.currency_code;
  const today = getLocalDate();
  const loggingIncomeAccount = loggingIncome
    ? ledger.accounts.find((candidate) => candidate.id === loggingIncome.account_id) ?? account
    : null;

  useEffect(() => {
    if (!editing) transactionDrafts.set(draftKey, { amount, note, date, categoryId, accountId });
  }, [draftKey, amount, note, date, categoryId, accountId, editing]);

  useEffect(() => {
    editTransactionRef.current = editTransaction;
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (activeRoute === "history" && editing) setEditing(null);
      if (activeRoute === "transaction-edit" && activeTransactionId && editing?.id !== activeTransactionId) {
        const transaction = ledger.transactions.find(({ id }) => id === activeTransactionId);
        if (transaction) editTransactionRef.current(transaction, false);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeRoute, activeTransactionId, editing, ledger.transactions]);

  useEffect(() => {
    if (activeRoute !== "history" || !activeTransactionId) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(`history-entry-${activeTransactionId}`)
        ?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeRoute, activeTransactionId, ledger.transactions]);

  /** Keep one mutation ID and initial planned intent until its logical action succeeds.
   * @param key - Serialized action type and create mode or transaction identity.
   * @param planned - Whether this create attempt started as a future-dated plan.
   * @param plannedDate - Date tied to that captured planned intent.
   * @returns The ID already associated with this action, or a new random ID.
   */
  function operationIdFor(key: string, planned?: boolean, plannedDate?: string): string {
    if (!operationAttempt.current || operationAttempt.current.key !== key)
      operationAttempt.current = {
        key,
        operationId: crypto.randomUUID(),
        planned,
        plannedDate,
      };
    return operationAttempt.current.operationId;
  }

  /**
   * Validate and create or replace the selected entry with a stable retry ID.
   * A failed write keeps the form values and original planned intent for another attempt.
   * @returns Resolves after applying the result or displaying validation/storage errors.
   */
  async function submitTransaction() {
    const isIncome = (editing?.kind ?? activeMode) === "income";
    const isEditing = editing !== null;
    const dateError = isIncome
      ? validateIncomeDate(date)
      : validateExpenseDate(date);
    if (dateError) {
      if (!quickEntry) setEditDetailsOpen(true);
      setError("");
      setFieldError({ field: "date", message: dateError });
      if (!quickEntry) {
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[aria-label="${isIncome ? "Income" : "Expense"} date"]`)?.focus());
      }
      return;
    }

    const isPlannedIncome = isIncome && (date > today ||
      (editing?.planned === 1 && editing.date <= today));
    const amountMinor = isIncome
      ? parseIncomeAmount(amount, activeAccount.decimal_places, isPlannedIncome)
      : parseExpenseAmount(amount, activeAccount.decimal_places);
    if (amountMinor === null) {
      const message = isIncome
          ? "Enter a valid income amount. Planned income may be zero; posted income must be greater than zero."
          : "Enter an expense amount greater than zero.";
      setError("");
      setFieldError({ field: "amount", message });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[aria-label="${editing ? "Transaction" : isIncome ? "Income" : "Expense"} amount"]`)?.focus());
      return;
    }

    setFieldError(null);
    setError("");
    setSaving(true);
    try {
      if (editing) {
        const request = {
          transactionId: editing.id,
          kind: editing.kind,
          currentAccountId: account.id,
          accountId: activeAccount.id,
          categoryId: categoryId || undefined,
          amountMinor,
          date,
          note: note.trim() || undefined,
        };
        const operationId = operationIdFor(JSON.stringify(["edit", request.kind, request.transactionId]));
        const result = await updateTransaction({ operationId, ...request });
        onLedgerChange(result.ledger);
        operationAttempt.current = null;
        setEditing(null);
        onSaved?.(`${editing.kind}:${editing.id}`, "Transaction updated.");
        onNavigate?.("history", account.id);
        transactionDrafts.delete(draftKey);
      } else {
        const request = {
          accountId: activeAccount.id,
          categoryId: categoryId || undefined,
          amountMinor,
          date,
          note: note.trim() || undefined,
        };
        const key = JSON.stringify(["create", activeMode]);
        const plannedForAttempt = date > getLocalDate();
        const operationId = operationIdFor(key, plannedForAttempt, date);
        const planned = operationAttempt.current?.plannedDate === date
          ? operationAttempt.current.planned ?? plannedForAttempt
          : plannedForAttempt;
        const result = isIncome
          ? await saveIncome({ operationId, ...request, planned })
          : await saveExpense({ operationId, ...request, categoryId: categoryId || "other", planned });
        onLedgerChange(result.ledger);
        const matchingTransaction = (transaction: TransactionRecord) =>
          transaction.kind === activeMode &&
          transaction.account_id === activeAccount.id &&
          transaction.amount_minor === amountMinor &&
          transaction.date === date &&
          (transaction.note ?? "") === (note.trim() || "");
        const previousIds = new Set(ledger.transactions.map(({ kind, id }) => `${kind}:${id}`));
        const savedTransaction = result.ledger.transactions.find(
          (transaction) => matchingTransaction(transaction) && !previousIds.has(`${transaction.kind}:${transaction.id}`),
        ) ?? result.ledger.transactions.find(matchingTransaction);
        if (savedTransaction) {
          const savedLabel = savedTransaction.planned ? "Planned entry saved." : isIncome ? "Income saved." : "Expense saved.";
          onSaved?.(`${savedTransaction.kind}:${savedTransaction.id}`, savedLabel);
        }
        operationAttempt.current = null;
      }
      setAmount("");
      setNote("");
      setDate(getLocalDate());
      setCategoryId(isIncome ? "" : "other");
      transactionDrafts.delete(draftKey);
      if (!isEditing) onBack();
    } catch (failure) {
      setError(userFacingFailure(failure, "save"));
    } finally {
      setSaving(false);
    }
  }

  /** Log one planned entry with an id that stays fixed when the write needs retrying.
   * @param transaction - Planned transaction selected from history.
   * @param actualAmountMinor - Positive income amount in minor units; omitted for expenses.
   * @returns Resolves after the post or displays validation and storage errors.
   */
  async function logPlanned(transaction: TransactionRecord, actualAmountMinor?: number) {
    const request = {
      operationType: "log" as const,
      transactionId: transaction.id,
      kind: transaction.kind,
      currentAccountId: account.id,
      accountId: transaction.account_id,
      categoryId: transaction.category_id ?? undefined,
      amountMinor: transaction.kind === "expense" ? transaction.amount_minor : actualAmountMinor,
      date: transaction.date,
      note: transaction.note ?? undefined,
    };
    if (!Number.isSafeInteger(request.amountMinor) || request.amountMinor! <= 0) {
      setError("Enter an income amount greater than zero.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const operationId = operationIdFor(JSON.stringify(["log", request.kind, request.transactionId]));
      const result = await updateTransaction({ operationId, ...request, amountMinor: request.amountMinor! });
      onLedgerChange(result.ledger);
      operationAttempt.current = null;
      setConfirmingLog(null);
      setLoggingIncome(null);
      setActualIncomeAmount("");
      onSaved?.(`${transaction.kind}:${transaction.id}`, `${transaction.kind === "income" ? "Income" : "Expense"} logged.`);
    } catch (failure) {
      setError(userFacingFailure(failure, "save"));
    } finally {
      setSaving(false);
    }
  }

  /** Validate the actual amount entered for planned income and start its log request.
   * Empty or invalid amounts leave the prompt open with an error.
   * @returns {void} Starts the asynchronous log operation when the amount is valid.
   */
  function confirmIncomeLog() {
    if (!loggingIncome) return;
    const originalAccount = ledger.accounts.find((candidate) => candidate.id === loggingIncome.account_id) ?? account;
    const amountMinor = parseIncomeAmount(actualIncomeAmount, originalAccount.decimal_places, false);
    if (amountMinor === null) {
      setError("Enter an income amount greater than zero.");
      return;
    }
    void logPlanned(loggingIncome, amountMinor);
  }

  /** Delete the confirmed history row using one stable operation ID across retries.
   * @returns Resolves after refresh or after displaying the storage error.
   */
  async function confirmDelete() {
    if (!confirmingDelete) return;
    const request = {
      transactionId: confirmingDelete.id,
      kind: confirmingDelete.kind,
      currentAccountId: account.id,
    };
    setSaving(true);
    setError("");
    try {
      const operationId = operationIdFor(JSON.stringify(["delete", request.kind, request.transactionId]));
      const result = await deleteTransaction({ operationId, ...request });
      onLedgerChange(result.ledger);
      operationAttempt.current = null;
      setConfirmingDelete(null);
      setEditing(null);
      onSaved?.(`${request.kind}:${request.transactionId}`, "Transaction deleted.");
    } catch (failure) {
      setError(userFacingFailure(failure, "save"));
    } finally {
      setSaving(false);
    }
  }

  /** Populate the editor with a saved transaction's account precision and fields.
   * @param transaction - Expense or income row selected from the current account's history.
   * @param navigate - Whether to push the transaction's edit URL after loading its fields.
   * @returns Nothing; updates local editor state.
   */
  function editTransaction(transaction: TransactionRecord, navigate = true) {
    const transactionAccount = ledger.accounts.find(
      (candidate) => candidate.id === transaction.account_id,
    ) ?? account;
    setEditing(transaction);
    setAccountId(transaction.account_id);
    setAmount(
      (transaction.amount_minor / 10 ** transactionAccount.decimal_places)
        .toFixed(transactionAccount.decimal_places),
    );
    setNote(transaction.note ?? "");
    setDate(transaction.date);
    setCategoryId(transaction.category_id ?? (transaction.kind === "expense" ? "other" : ""));
    setError("");
    setQuickPicker(null);
    setNoteExpanded(Boolean(transaction.note));
    if (navigate) onNavigate?.("transaction-edit", account.id, transaction.id);
  }
  const isIncome = (editing?.kind ?? activeMode) === "income";
  const plannedNotice = date > today || editing?.planned === 1
    ? editing?.planned === 1
      ? "This entry is still planned. Its balance will change only when you log it."
      : `A future-dated ${isIncome ? "income" : "expense"} stays planned and does not change the balance until you log it.`
    : null;
  const originalAccount = editing
    ? ledger.accounts.find((candidate) => candidate.id === editing.account_id) ?? account
    : account;
  const editableAccounts = ledger.accounts.filter((candidate) =>
    candidate.currency_code === originalAccount.currency_code &&
    (!isIncome || ["debit", "credit"].includes(candidate.type)),
  );

  if (activeMode === "history" && !editing) {
    const historyTransactions = ledger.transactions.filter((transaction) =>
      historyFilter === "all" || (historyFilter === "planned" ? Boolean(transaction.planned) : !transaction.planned),
    );
    const historyItems = [
      ...historyTransactions.map((transaction) => ({
        kind: "transaction" as const,
        id: transaction.id,
        date: transaction.date,
        createdAt: transaction.created_at,
        transaction,
      })),
      ...(historyFilter === "planned" ? [] : ledger.transfers.map((transfer) => ({
        kind: "transfer" as const,
        id: transfer.id,
        date: transfer.date,
        createdAt: transfer.created_at,
        transfer,
      }))),
    ].sort((left, right) =>
      right.date.localeCompare(left.date) ||
      right.createdAt.localeCompare(left.createdAt) ||
      right.id.localeCompare(left.id),
    );

    return (
      <View style={styles.content}>
        <BackButton label={historyBackLabel} onPress={onBack} />
        <Text accessibilityRole="header" nativeID="route-heading" style={styles.title}>Transaction history</Text>
        {ledger.accounts.length > 1 ? (
          <View style={styles.historyControls}>
            <Text style={styles.label}>Account</Text>
            <View accessibilityRole="group" accessibilityLabel="History accounts" style={styles.categories}>
              {ledger.accounts.map((candidate) => (
                <Pressable
                  key={candidate.id}
                  accessibilityRole="button"
                  accessibilityLabel={`History account ${candidate.name} · ${candidate.currency_code}`}
                  accessibilityState={{ selected: candidate.id === account.id }}
                  aria-pressed={candidate.id === account.id}
                  onPress={() => {
                    if (candidate.id !== account.id) onNavigate?.("history", candidate.id);
                  }}
                  style={[styles.category, candidate.id === account.id && styles.categorySelected]}
                >
                  <Text style={[styles.categoryText, candidate.id === account.id && styles.categoryTextSelected]}>
                    {candidate.name} · {candidate.currency_code}{candidate.id === account.id ? "  ✓" : ""}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <View style={styles.balanceSummary}>
          <Text style={styles.label}>Current balance</Text>
          <Text style={styles.balance} accessibilityLabel={balancesHidden ? "Balance hidden" : undefined}>
            {balancesHidden ? "••••" : formatMoney(account.balance_minor, account.currency_code, account.decimal_places)}
          </Text>
        </View>
        <View style={styles.historyControls}>
          <Text style={styles.label}>Activity</Text>
          <View accessibilityRole="group" accessibilityLabel="Filter activity" style={styles.categories}>
            {([
              ["all", "All activity"],
              ["posted", "Posted"],
              ["planned", "Planned"],
            ] as const).map(([filter, label]) => (
              <Pressable
                key={filter}
                accessibilityRole="button"
                accessibilityLabel={filter === "all" ? label : `${label} activity`}
                accessibilityState={{ selected: historyFilter === filter }}
                aria-pressed={historyFilter === filter}
                onPress={() => setHistoryFilter(filter)}
                style={[styles.category, historyFilter === filter && styles.categorySelected]}
              >
                <Text style={[styles.categoryText, historyFilter === filter && styles.categoryTextSelected]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        {historyItems.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>
              {historyFilter === "planned" ? "No planned entries" : historyFilter === "posted" ? "No posted activity" : "No entries yet"}
            </Text>
            <Text style={styles.copy}>
              {historyFilter === "all" ? "Your activity will appear here after your first entry." : "Choose All activity to see the rest of this account's history."}
            </Text>
          </View>
        ) : (
          <ScrollView style={styles.history}>
            {historyItems.map((item) => item.kind === "transaction" ? (() => {
                const transaction = item.transaction;
                const categoryLabel = transaction.category_label ?? "Income";
                const amountLabel = formatMoney(
                  transaction.amount_minor,
                  account.currency_code,
                  account.decimal_places,
                );
                return (
                  <View key={`${transaction.kind}:${transaction.id}`} nativeID={`history-entry-${transaction.kind}:${transaction.id}`} style={styles.entry}>
                  <View style={styles.entryMain}>
                    <View style={styles.entryCopy}>
                      <Text style={styles.entryTitle}>
                        {transaction.note || categoryLabel}
                      </Text>
                      <Text style={styles.meta}>
                        {categoryLabel} · {transaction.date} · {account.name}
                        {transaction.planned
                          ? transaction.date < today ? " · Overdue" : " · Planned"
                          : ""}
                      </Text>
                    </View>
                    <Text
                      style={
                        transaction.kind === "income"
                          ? styles.incomeAmount
                          : styles.entryAmount
                      }
                    >
                      {transaction.kind === "income" ? "+" : ""}{amountLabel}
                    </Text>
                  </View>
                  {transaction.transfer_id ? null : (
                    <View style={styles.entryActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${transaction.note || categoryLabel}`}
                        onPress={() => editTransaction(transaction)}
                        style={styles.actionButton}
                      >
                        <Text style={styles.actionText}>Edit</Text>
                      </Pressable>
                      {transaction.planned ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Log ${transaction.note || categoryLabel}`}
                          onPress={() => {
                            setError("");
                            if (transaction.kind === "income") {
                              setLoggingIncome(transaction);
                              setActualIncomeAmount("");
                            } else setConfirmingLog(transaction);
                          }}
                          style={styles.actionButton}
                        >
                          <Text style={styles.actionText}>Log</Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${transaction.note || categoryLabel}`}
                        onPress={() => { setConfirmingDelete(transaction); setError(""); }}
                        style={styles.actionButton}
                      >
                        <Text style={styles.deleteText}>Delete</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })() : (
              <View key={`transfer:${item.transfer.id}`} nativeID={`history-entry-transfer:${item.transfer.id}`} style={styles.entry}>
                <View style={styles.entryMain}>
                  <View style={styles.entryCopy}>
                    <Text style={styles.entryTitle}>
                      {item.transfer.direction === "outgoing"
                        ? `Transfer to ${item.transfer.to_account_name}`
                        : `Transfer from ${item.transfer.from_account_name}`}
                    </Text>
                    <Text style={styles.meta}>{item.transfer.date} · {account.name}</Text>
                    {item.transfer.note ? <Text style={styles.meta}>{item.transfer.note}</Text> : null}
                    <Text style={styles.meta}>
                      Sent {formatMoney(item.transfer.amount_minor, item.transfer.from_currency_code, item.transfer.from_decimal_places)} {item.transfer.from_currency_code}
                      {" · received "}
                      {formatMoney(item.transfer.received_amount_minor, item.transfer.to_currency_code, item.transfer.to_decimal_places)} {item.transfer.to_currency_code}
                    </Text>
                    {item.transfer.from_currency_code !== item.transfer.to_currency_code ? (
                      <Text style={styles.meta}>
                        Rate: 1 {item.transfer.from_currency_code} = {item.transfer.exchange_rate} {item.transfer.to_currency_code}
                      </Text>
                    ) : null}
                    {item.transfer.fee_amount_minor > 0 ? (
                      <Text style={styles.meta}>
                        Fee: {formatMoney(item.transfer.fee_amount_minor, item.transfer.from_currency_code, item.transfer.from_decimal_places)} {item.transfer.from_currency_code}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.entryAmount}>
                    {formatMoney(
                      item.transfer.direction === "outgoing"
                        ? -item.transfer.amount_minor
                        : item.transfer.received_amount_minor,
                      item.transfer.direction === "outgoing"
                        ? item.transfer.from_currency_code
                        : item.transfer.to_currency_code,
                      item.transfer.direction === "outgoing"
                        ? item.transfer.from_decimal_places
                        : item.transfer.to_decimal_places,
                    )}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
        {confirmingDelete ? (
          <View style={styles.confirmation}>
            <Text style={styles.label}>Delete this {confirmingDelete.kind}?</Text>
            <Text style={styles.copy}>It will be removed from history and the account balance will be recalculated.</Text>
            <View style={styles.entryActions}>
              <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(null)} style={styles.actionButton}>
                <Text style={styles.actionText}>Cancel delete</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => void confirmDelete()} style={styles.deleteButton}>
                <Text style={styles.deleteText}>{saving ? "Deleting…" : "Confirm delete"}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {confirmingLog ? (
          <View style={styles.confirmation}>
            <Text style={styles.label}>Log this expense?</Text>
            <Text style={styles.copy}>The expense will use {confirmingLog.date > today ? "today's date" : "its scheduled date"} and change the account balance.</Text>
            <View style={styles.entryActions}>
              <Pressable accessibilityRole="button" onPress={() => setConfirmingLog(null)} style={styles.actionButton}>
                <Text style={styles.actionText}>Cancel log</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => void logPlanned(confirmingLog)} style={styles.saveButton}>
                <Text style={styles.saveText}>{saving ? "Logging…" : "Confirm log expense"}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {loggingIncome ? (
          <View style={styles.confirmation}>
            <Text style={styles.label}>Actual income amount ({loggingIncomeAccount?.currency_code ?? currency})</Text>
            <Text style={styles.copy}>The income will use {loggingIncome.date > today ? "today's date" : "its scheduled date"}.</Text>
            <TextInput
              accessibilityLabel="Actual income amount"
              value={actualIncomeAmount}
              onChangeText={setActualIncomeAmount}
              keyboardType="decimal-pad"
              placeholder="0"
              style={styles.input}
            />
            <View style={styles.entryActions}>
              <Pressable accessibilityRole="button" onPress={() => setLoggingIncome(null)} style={styles.actionButton}>
                <Text style={styles.actionText}>Cancel log</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={confirmIncomeLog} style={styles.saveButton}>
                <Text style={styles.saveText}>{saving ? "Logging…" : "Confirm log income"}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    );
  }

  const categories = isIncome
    ? [{ id: "", label: "No category" }, ...ledger.income_categories]
    : ledger.expense_categories;
  const entryAccounts = ledger.accounts.filter((candidate) =>
    !isIncome || ["debit", "credit"].includes(candidate.type),
  );
  const selectedCategory = categories.find((category) => category.id === categoryId)?.label
    ?? (isIncome ? "No category" : "Other");

  const editedAccount = editing
    ? ledger.accounts.find((candidate) => candidate.id === editing.account_id) ?? account
    : null;
  const originalAmount = editing && editedAccount
    ? (editing.amount_minor / 10 ** editedAccount.decimal_places).toFixed(editedAccount.decimal_places)
    : "";
  const isDirty = editing
    ? amount !== originalAmount || note !== (editing.note ?? "") || date !== editing.date ||
      categoryId !== (editing.category_id ?? (editing.kind === "expense" ? "other" : "")) || accountId !== editing.account_id
    : amount !== "" || note !== "" || date !== today ||
      categoryId !== (activeMode === "expense" ? "other" : "") || accountId !== initialAccountId;

  function cancelEntry() {
    transactionDrafts.delete(draftKey);
    setAmount("");
    setNote("");
    setDate(getLocalDate());
    setCategoryId(activeMode === "expense" ? "other" : "");
    setError("");
    setFieldError(null);
    setQuickPicker(null);
    setNoteExpanded(false);
    if (editing) onNavigate?.("history", account.id);
    else onBack();
  }

  const showEditDetails = !editReturnLabel || editDetailsOpen;
  const saveLabel = saving ? "Saving…" : editing ? "Save changes" : isIncome ? "Save income" : "Save expense";
  const saveButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saveLabel}
      accessibilityHint={quickEntry || editing ? "Keyboard shortcut Control or Command plus Enter" : undefined}
      disabled={saving || (quickEntry && isIncome && entryAccounts.length === 0)}
      nativeID={quickEntry || editing ? "quick-entry-save" : undefined}
      onPress={() => void submitTransaction()}
      style={[styles.saveButton, saving && styles.disabled]}
    >
      <Text style={styles.saveText}>{saveLabel}</Text>
      {(quickEntry || editing) && !saving ? <Text nativeID="entry-keyboard-shortcut" style={styles.saveShortcut}>Ctrl or ⌘ + Enter</Text> : null}
    </Pressable>
  );

  const amountField = (
    <>
      <Text style={[styles.label, quickEntry && styles.quickAmountLabel]}>Amount ({currency})</Text>
      <TextInput
        accessibilityLabel={editing ? "Transaction amount" : isIncome ? "Income amount" : "Expense amount"}
        accessibilityHint={fieldError?.field === "amount" ? fieldError.message : undefined}
        value={amount}
        selectTextOnFocus={Boolean(editing)}
        onChangeText={(value) => { setAmount(value); if (fieldError?.field === "amount") setFieldError(null); }}
        keyboardType={activeAccount.decimal_places ? "decimal-pad" : "number-pad"}
        placeholder="0"
        style={[styles.input, (quickEntry || editing) && styles.quickAmountInput]}
      />
      {fieldError?.field === "amount" ? <Text accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
    </>
  );
  const quickDateLabel = date === today
    ? "Today"
    : validateExpenseDate(date)
      ? "Choose date"
      : new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${date}T12:00:00`));
  const quickPickerLabel = quickPicker === "account" ? "Choose wallet" : quickPicker === "category" ? "Choose category" : "Choose date";
  const title = editing
    ? `Edit ${isIncome ? "income" : "expense"}`
    : quickEntry ? "Add transaction" : isIncome ? "Add income" : "Add an expense";

  if (quickEntry) {
    return (
      <View style={styles.content}>
        <FormHeader title={title} dirty={isDirty} onClose={cancelEntry} disabled={saving} />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {amountField}
        <View testID="quick-entry-defaults" accessibilityRole="group" accessibilityLabel="Entry details" style={styles.quickRows}>
          {([
            ["Wallet", `${activeAccount.name} · ${currency}`, "account"],
            ["Category", selectedCategory, "category"],
            ["Date", quickDateLabel, "date"],
          ] as const).map(([label, value, picker]) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={() => setQuickPicker(picker)} style={styles.quickRow}>
              <View style={styles.quickRowCopy}>
                <Text style={styles.quickRowLabel}>{label}</Text>
                <Text style={styles.quickRowValue}>{value}</Text>
              </View>
              <Svg width={18} height={18} viewBox="0 0 24 24" accessible={false}>
                <Path d="m9 18 6-6-6-6" fill="none" stroke={accentText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </Pressable>
          ))}
        </View>
        {fieldError?.field === "date" ? <Text nativeID="transaction-date-error" accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
        <View style={styles.entryModes}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !isIncome }}
            aria-pressed={!isIncome}
            onPress={() => {
              setQuickMode("expense");
              setCategoryId("other");
              setError("");
              setFieldError(null);
              onModeChange?.("expense", accountId);
            }}
            style={[styles.entryMode, !isIncome && styles.entryModeSelected]}
          >
            <Text style={[styles.entryModeText, !isIncome && styles.entryModeTextSelected]}>Money out</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isIncome }}
            aria-pressed={isIncome}
            onPress={() => {
              setQuickMode("income");
              setCategoryId("");
              setError("");
              setFieldError(null);
              if (ledger.accounts.find((candidate) => candidate.id === accountId)?.type === "assets") {
                const firstEligible = ledger.accounts.find((candidate) => ["debit", "credit"].includes(candidate.type));
                if (firstEligible) {
                  setAccountId(firstEligible.id);
                  onAccountChange?.(firstEligible.id);
                  onModeChange?.("income", firstEligible.id);
                } else onModeChange?.("income", accountId);
              } else onModeChange?.("income", accountId);
            }}
            style={[styles.entryMode, isIncome && styles.entryModeSelected]}
          >
            <Text style={[styles.entryModeText, isIncome && styles.entryModeTextSelected]}>Money in</Text>
          </Pressable>
          {onOpenTransfer ? (
            <Pressable accessibilityRole="button" onPress={() => onOpenTransfer(accountId)} style={styles.entryMode}>
              <Text style={styles.entryModeText}>Transfer</Text>
            </Pressable>
          ) : null}
        </View>
        {isIncome && entryAccounts.length === 0 ? (
          <Text accessibilityRole="alert" style={styles.error}>Add a debit or credit account in Wallet to record money in.</Text>
        ) : null}
        {plannedNotice ? <Text style={styles.hint}>{plannedNotice}</Text> : null}
        {noteExpanded ? (
          <>
            <Text style={styles.label}>Note (optional)</Text>
            <TextInput accessibilityLabel={isIncome ? "Income note" : "Expense note"} value={note} onChangeText={setNote} placeholder="Add a note" style={styles.input} />
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setNoteExpanded(true)} style={styles.addNote}>
            <Text style={styles.backText}>Add note (optional)</Text>
          </Pressable>
        )}
        {saveButton}
        <Modal transparent visible={Boolean(quickPicker)} animationType="slide" onRequestClose={() => setQuickPicker(null)}>
          <View style={styles.pickerOverlay}>
            <View
              nativeID="quick-transaction-picker-dialog"
              accessibilityRole="dialog"
              accessibilityLabel={quickPickerLabel}
              accessibilityViewIsModal
              aria-modal={true}
              tabIndex={-1}
              style={styles.pickerSheet}
            >
              <Text accessibilityRole="header" style={styles.pickerTitle}>{quickPickerLabel}</Text>
              <ScrollView
                testID="quick-picker-options"
                accessibilityRole="group"
                accessibilityLabel={quickPicker === "account" ? "Choose wallet" : quickPicker === "category" ? "Choose category" : "Choose date"}
                style={styles.pickerOptions}
                contentContainerStyle={styles.pickerOptionsContent}
                keyboardShouldPersistTaps="handled"
              >
                {quickPicker === "account" ? entryAccounts.map((candidate) => (
                  <Pressable key={candidate.id} accessibilityRole="button" accessibilityState={{ selected: candidate.id === activeAccount.id }} aria-pressed={candidate.id === activeAccount.id} onPress={() => {
                    setAccountId(candidate.id);
                    onAccountChange?.(candidate.id);
                    setQuickPicker(null);
                  }} style={[styles.pickerOption, candidate.id === activeAccount.id && styles.pickerOptionSelected]}>
                    <Text style={styles.categoryText}>{candidate.name} · {candidate.currency_code}</Text>
                    <Text style={styles.accountChoiceBalance}>{balancesHidden ? "Balance hidden" : formatMoney(candidate.balance_minor, candidate.currency_code, candidate.decimal_places)}</Text>
                  </Pressable>
                )) : null}
                {quickPicker === "category" ? categories.map((category) => (
                  <Pressable key={category.id || "no-category"} accessibilityRole="button" accessibilityState={{ selected: category.id === categoryId }} aria-pressed={category.id === categoryId} onPress={() => {
                    setCategoryId(category.id);
                    setQuickPicker(null);
                  }} style={[styles.pickerOption, category.id === categoryId && styles.pickerOptionSelected]}>
                    <Text style={styles.categoryText}>{category.label}</Text>
                  </Pressable>
                )) : null}
                {quickPicker === "date" ? (
                  <View style={styles.pickerDate}>
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: date === today }} aria-pressed={date === today} onPress={() => { setDate(today); if (fieldError?.field === "date") setFieldError(null); setQuickPicker(null); }} style={styles.pickerOption}>
                      <Text style={styles.categoryText}>Today</Text>
                    </Pressable>
                    {createElement("input", {
                      "aria-label": isIncome ? "Income date" : "Expense date",
                      "aria-describedby": fieldError?.field === "date" ? "transaction-date-error" : undefined,
                      "aria-invalid": fieldError?.field === "date" ? "true" : undefined,
                      type: "date",
                      value: date,
                      onChange: (event: { currentTarget: { value: string } }) => {
                        setDate(event.currentTarget.value);
                        if (fieldError?.field === "date") setFieldError(null);
                      },
                      style: { boxSizing: "border-box", width: "100%", padding: 14, border: "1px solid var(--kuwi-field-boundary)", borderRadius: 12, fontSize: 17, color: ink, backgroundColor: "var(--kuwi-surface)" },
                    })}
                  </View>
                ) : null}
              </ScrollView>
              <Pressable accessibilityRole="button" onPress={() => setQuickPicker(null)} style={styles.pickerDone}>
                <Text style={styles.pickerDoneText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.content}>
      <FormHeader title={title} dirty={isDirty} onClose={cancelEntry} disabled={saving} />
      {(!editing || !editReturnLabel) ? <View style={styles.balanceSummary}>
        <Text style={styles.label}>Current balance</Text>
        <Text style={styles.balance} accessibilityLabel={balancesHidden ? "Balance hidden" : undefined}>
          {balancesHidden ? "••••" : formatMoney(activeAccount.balance_minor, currency, activeAccount.decimal_places)}
        </Text>
      </View> : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {editing && editReturnLabel ? (
        <View style={styles.editContext}>
          {editing.note ? <Text style={styles.label}>{editing.note}</Text> : null}
          <Text style={styles.meta}>{selectedCategory} · {activeAccount.name} · {date === today ? "Today" : date}</Text>
        </View>
      ) : null}
      {editing ? amountField : null}
      {editing && editReturnLabel ? (
        <Pressable accessibilityRole="button" aria-expanded={editDetailsOpen} onPress={() => setEditDetailsOpen(!editDetailsOpen)} style={styles.back}>
          <Text style={styles.backText}>{editDetailsOpen ? "Hide extra details" : "Edit account, category, date or note"}</Text>
        </Pressable>
      ) : null}
      {editing && showEditDetails ? (
        <>
          <Text style={styles.label}>Account ({originalAccount.currency_code})</Text>
          <View accessibilityRole="group" accessibilityLabel="Transaction wallets" style={styles.categories}>
            {editableAccounts.map((candidate) => (
              <Pressable
                key={candidate.id}
                accessibilityRole="button"
                aria-pressed={candidate.id === activeAccount.id}
                accessibilityLabel={candidate.name}
                accessibilityState={{ selected: candidate.id === activeAccount.id }}
                onPress={() => setAccountId(candidate.id)}
                style={[styles.category, candidate.id === activeAccount.id && styles.categorySelected]}
              >
                <Text style={[styles.categoryText, candidate.id === activeAccount.id && styles.categoryTextSelected]}>
                  {candidate.name}{candidate.id === activeAccount.id ? "  ✓" : ""}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {!editing ? amountField : null}
      {showEditDetails ? <>
      <Text style={styles.label}>{isIncome ? "Category (optional)" : "Category"}</Text>
      <View accessibilityRole="group" accessibilityLabel="Transaction categories" style={styles.categories}>
        {categories.map((category) => (
          <Pressable
            key={category.id || "no-category"}
            accessibilityRole="button"
            aria-pressed={categoryId === category.id}
            accessibilityLabel={category.label}
            accessibilityState={{ selected: categoryId === category.id }}
            onPress={() => setCategoryId(category.id)}
            style={[
              styles.category,
              categoryId === category.id && styles.categorySelected,
            ]}
          >
            <Text
              style={[
                styles.categoryText,
                categoryId === category.id && styles.categoryTextSelected,
              ]}
            >
              {category.label}
              {categoryId === category.id ? "  ✓" : ""}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Date</Text>
      {createElement("input", {
        "aria-label": isIncome ? "Income date" : "Expense date",
        "aria-describedby": fieldError?.field === "date" ? "transaction-date-error" : undefined,
        "aria-invalid": fieldError?.field === "date" ? "true" : undefined,
        type: "date",
        value: date,
        onChange: (event: { currentTarget: { value: string } }) => {
          setDate(event.currentTarget.value);
          if (fieldError?.field === "date") setFieldError(null);
        },
        style: {
          boxSizing: "border-box",
          width: "100%",
          padding: 16,
          border: "1px solid var(--kuwi-field-boundary)",
          borderRadius: 14,
          fontSize: 18,
          color: ink,
          backgroundColor: "var(--kuwi-surface)",
        },
      })}
      {fieldError?.field === "date" ? <Text nativeID="transaction-date-error" accessibilityRole="alert" style={styles.error}>{fieldError.message}</Text> : null}
      {plannedNotice ? <Text style={styles.hint}>{plannedNotice}</Text> : null}
      <Text style={styles.label}>Note</Text>
      <TextInput
        accessibilityLabel={isIncome ? "Income note" : "Expense note"}
        value={note}
        onChangeText={setNote}
        placeholder="What was it for?"
        style={styles.input}
      />
      </> : null}
      {saveButton}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  editContext: { gap: 4, borderRadius: 14, backgroundColor: "var(--kuwi-selected)", padding: 12 },
  saveShortcut: { fontSize: 11, color: "var(--kuwi-accent-on)" },
  entryModes: { flexDirection: "row", gap: 10 },
  entryMode: { flex: 1, alignItems: "center", minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: "var(--kuwi-input-border)", borderRadius: 14, backgroundColor: "var(--kuwi-surface)" },
  entryModeSelected: { borderWidth: 2, borderColor: sage, backgroundColor: "var(--kuwi-selected)" },
  entryModeText: { color: ink, fontSize: 16, fontWeight: "600" },
  entryModeTextSelected: { fontWeight: "800" },
  back: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  backText: { color: accentText, fontSize: 15, fontWeight: "700" },
  title: { color: ink, fontFamily: "system-ui", fontSize: 28, lineHeight: 34, fontWeight: "800" },
  copy: { color: ink, fontSize: 16, lineHeight: 24 },
  emptyState: { alignItems: "center", gap: 10, paddingVertical: 12 },
  emptyTitle: { color: ink, fontSize: 18, lineHeight: 24, fontWeight: "700" },
  label: { color: ink, fontSize: 15, fontWeight: "700" },
  quickAmountLabel: { fontSize: 16 },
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
  quickAmountInput: { minHeight: 72, fontSize: 30, fontWeight: "700" },
  quickRows: { gap: 4, borderTopWidth: 1, borderTopColor: "var(--kuwi-divider)", borderBottomWidth: 1, borderBottomColor: "var(--kuwi-divider)" },
  quickRow: { minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 8 },
  quickRowCopy: { flex: 1, gap: 2 },
  quickRowLabel: { color: "var(--kuwi-secondary-text)", fontSize: 12, lineHeight: 16, fontWeight: "600" },
  quickRowValue: { color: ink, fontSize: 15, lineHeight: 20, fontWeight: "700" },
  addNote: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center" },
  pickerOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "color-mix(in srgb, var(--kuwi-ink) 42%, transparent)" },
  pickerSheet: { maxHeight: "78%", gap: 10, padding: 22, paddingBottom: "max(22px, env(safe-area-inset-bottom))", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: "var(--kuwi-page)" },
  pickerOptions: { flex: 1, minHeight: 0 },
  pickerOptionsContent: { gap: 10 },
  pickerTitle: { color: ink, fontSize: 21, lineHeight: 27, fontWeight: "800" },
  pickerOption: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: "var(--kuwi-surface)" },
  pickerOptionSelected: { backgroundColor: "var(--kuwi-selected)" },
  pickerDate: { gap: 10 },
  pickerDone: { minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "var(--kuwi-accent-button)" },
  pickerDoneText: { color: "var(--kuwi-accent-on)", fontSize: 15, fontWeight: "700" },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  accountChoiceBalance: { color: "var(--kuwi-secondary-text)", fontSize: 12 },
  category: {
    minWidth: "30%",
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "var(--kuwi-input-border)",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "var(--kuwi-surface)",
  },
  categorySelected: { backgroundColor: sage, borderColor: sage },
  categoryText: { color: ink, fontWeight: "600" },
  categoryTextSelected: { color: "var(--kuwi-accent-on)" },
  saveButton: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: sage,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: "var(--kuwi-accent-on)", fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.55 },
  hint: { color: "var(--kuwi-secondary-text)", fontSize: 13, lineHeight: 19 },
  error: {
    padding: 14,
    borderRadius: 12,
    color: "var(--kuwi-error-fg)",
    backgroundColor: "var(--kuwi-error-bg)",
  },
  balanceSummary: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "var(--kuwi-divider)",
    gap: 6,
  },
  balance: { color: ink, fontSize: 26, fontWeight: "700" },
  history: { maxHeight: 460 },
  historyControls: { gap: 8 },
  entry: {
    gap: 10,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "var(--kuwi-divider)",
  },
  entryMain: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  entryCopy: { flex: 1, gap: 5 },
  entryTitle: { color: ink, fontSize: 16, fontWeight: "700" },
  meta: { color: "var(--kuwi-secondary-text)", fontSize: 12, lineHeight: 18 },
  entryAmount: { color: ink, fontSize: 16, fontWeight: "700" },
  incomeAmount: { color: accentText, fontSize: 16, fontWeight: "700" },
  success: { color: "var(--kuwi-success-fg)", fontSize: 14, fontWeight: "600" },
  entryActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionButton: {
    minHeight: 44,
    minWidth: 48,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "var(--kuwi-input-border)",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "var(--kuwi-surface)",
  },
  actionText: { color: accentText, fontSize: 13, fontWeight: "700" },
  deleteText: { color: "var(--kuwi-error-fg)", fontSize: 13, fontWeight: "700" },
  deleteButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "var(--kuwi-danger-border)",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "var(--kuwi-error-bg)",
  },
  confirmation: {
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "var(--kuwi-danger-border)",
    borderRadius: 14,
    backgroundColor: "var(--kuwi-danger-surface)",
  },
});

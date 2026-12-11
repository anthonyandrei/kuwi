import { createPortal } from "react-dom";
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
import { removeTransfer } from "../transfers/commands";
import Svg, { Path } from "react-native-svg";
import {
  getLocalDate,
  parseExpenseAmount,
  parseIncomeAmount,
  validateExpenseDate,
  validateIncomeDate,
} from "./entry";
import type { Account, TransactionLedger, TransactionRecord, TransferRecord } from "../storage/client";
import { ActionIcon, ActionLabel, BackButton, FormHeader } from "../ui/ScreenControls";
import { userFacingFailure } from "../ui/feedback";
import { useDialogFocus } from "../ui/dialogFocus";

const ink = "var(--kuwi-ink)";
const sage = "var(--kuwi-accent-button)";
const accentText = "var(--kuwi-accent-text)";
const historyPageSize = 40;
const transactionDrafts = new Map<string, { amount: string; note: string; date: string; categoryId: string; categories: Record<"expense" | "income", string>; accountId: string }>();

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
  confirmPlannedLog = false,
  balancesHidden = false,
  historyBackLabel = "Back to account",
  onCorrectTransfer,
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
  confirmPlannedLog?: boolean;
  balancesHidden?: boolean;
  historyBackLabel?: string;
  onCorrectTransfer?: (sourceAccountId: string) => void;
  onNavigate?: (view: string, accountId: string, transactionId?: string) => void;
}) {
  const [quickMode, setQuickMode] = useState<"expense" | "income">(mode === "income" ? "income" : "expense");
  const [historyFilter, setHistoryFilter] = useState<"all" | "posted" | "planned">("all");
  const [historyPage, setHistoryPage] = useState<{
    accountId: string;
    filter: "all" | "posted" | "planned";
    count: number;
  }>({ accountId: ledger.account.id, filter: "all", count: historyPageSize });
  const activeMode = quickEntry ? quickMode : mode;
  const draftKey = `${ledger.account.id}:${quickEntry ? "quick-entry" : mode}`;
  const savedDraft = transactionDrafts.get(draftKey);
  const initialAccountId = useRef(ledger.account.id).current;
  const [amount, setAmount] = useState(savedDraft?.amount ?? "");
  const [note, setNote] = useState(savedDraft?.note ?? "");
  const [date, setDate] = useState(savedDraft?.date ?? getLocalDate());
  const [categoryId, setCategoryIdState] = useState(savedDraft?.categoryId ?? (activeMode === "expense" ? "other" : ""));
  const [modeCategoryIds, setModeCategoryIds] = useState<Record<"expense" | "income", string>>(
    savedDraft?.categories ?? { expense: savedDraft?.categoryId ?? "other", income: "" },
  );
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{ field: "amount" | "date"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<TransactionRecord | null>(null);
  const [confirmingTransferRemoval, setConfirmingTransferRemoval] = useState<TransferRecord | null>(null);
  const [removedTransfer, setRemovedTransfer] = useState<TransferRecord | null>(null);
  const [confirmingLog, setConfirmingLog] = useState<TransactionRecord | null>(null);
  const [loggingIncome, setLoggingIncome] = useState<TransactionRecord | null>(null);
  const [actualIncomeAmount, setActualIncomeAmount] = useState("");
  const [accountId, setAccountId] = useState(savedDraft?.accountId ?? ledger.account.id);
  const [quickPicker, setQuickPicker] = useState<"account" | "category" | "date" | null>(null);
  const [pendingWallet, setPendingWallet] = useState<Account | null>(null);
  useDialogFocus(Boolean(quickPicker), "quick-transaction-picker-dialog", () => setQuickPicker(null));
  useDialogFocus(Boolean(pendingWallet), "quick-wallet-currency-dialog", () => setPendingWallet(null), "quick-entry-wallet-trigger");
  useDialogFocus(Boolean(confirmingTransferRemoval), "remove-transfer-dialog", () => setConfirmingTransferRemoval(null));
  const [noteExpanded, setNoteExpanded] = useState(Boolean(savedDraft?.note));
  const operationAttempt = useRef<{
    key: string;
    operationId: string;
    planned?: boolean;
    plannedDate?: string;
  } | null>(null);
  const transferRemovalAttempt = useRef<{ transferId: string; operationId: string } | null>(null);
  const editTransactionRef = useRef<(transaction: TransactionRecord, navigate?: boolean) => void>(() => {});
  const { account } = ledger;
  const activeAccount = ledger.accounts.find((candidate) => candidate.id === accountId) ?? account;
  const currency = activeAccount.currency_code;
  const today = getLocalDate();
  const loggingIncomeAccount = loggingIncome
    ? ledger.accounts.find((candidate) => candidate.id === loggingIncome.account_id) ?? account
    : null;

  function chooseWallet(nextAccount: typeof account, clearAmount: boolean) {
    setAccountId(nextAccount.id);
    if (clearAmount) setAmount("");
    setPendingWallet(null);
    onAccountChange?.(nextAccount.id);
  }

  function chooseCategory(nextCategoryId: string) {
    setCategoryIdState(nextCategoryId);
    if (quickEntry && activeMode !== "history") {
      setModeCategoryIds((current) => current[activeMode] === nextCategoryId
        ? current
        : { ...current, [activeMode]: nextCategoryId });
    }
  }

  function focusHistoryElement(id: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const target = document.getElementById(id);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
    }));
  }

  function focusPlannedConfirmation() {
    requestAnimationFrame(() => {
      const confirmation = document.getElementById("planned-log-confirmation");
      confirmation?.scrollIntoView({ block: "center" });
      confirmation?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    if (!editing) transactionDrafts.set(draftKey, {
      amount, note, date, categoryId, categories: { ...modeCategoryIds, [activeMode]: categoryId }, accountId,
    });
  }, [draftKey, amount, note, date, categoryId, modeCategoryIds, accountId, editing, activeMode]);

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

  useEffect(() => {
    if (!confirmPlannedLog || !activeTransactionId) return;
    const transactionId = activeTransactionId.replace(/^(expense|income):/, "");
    const transaction = ledger.transactions.find((item) => item.id === transactionId);
    if (!transaction?.planned) return;
    const frame = requestAnimationFrame(() => {
      setError("");
      if (transaction.kind === "income") {
        setLoggingIncome(transaction);
        setActualIncomeAmount("");
      } else {
        setConfirmingLog(transaction);
      }
      focusPlannedConfirmation();
    });
    return () => cancelAnimationFrame(frame);
  }, [confirmPlannedLog, activeTransactionId, ledger.transactions]);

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
    if (isIncome && !["debit", "credit"].includes(activeAccount.type)) {
      setError(entryAccounts.length
        ? "Assets wallets cannot receive income. Choose a Debit or Credit wallet."
        : "Assets wallets cannot receive income. Add a Debit or Credit wallet in Wallet first.");
      if (quickEntry && entryAccounts.length) setQuickPicker("account");
      return;
    }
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
      setCategoryIdState(isIncome ? "" : "other");
      setModeCategoryIds({ expense: "other", income: "" });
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
      focusHistoryElement(historyFilter === "planned"
        ? "history-status-filter"
        : "history-entry-" + transaction.kind + ":" + transaction.id);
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

  async function confirmRemoveTransfer() {
    if (!confirmingTransferRemoval) return;
    const transferId = confirmingTransferRemoval.id;
    if (transferRemovalAttempt.current?.transferId !== transferId) {
      transferRemovalAttempt.current = { transferId, operationId: crypto.randomUUID() };
    }
    setSaving(true);
    setError("");
    try {
      const result = await removeTransfer({
        operationId: transferRemovalAttempt.current.operationId,
        transferId,
        currentAccountId: account.id,
      });
      transferRemovalAttempt.current = null;
      setConfirmingTransferRemoval(null);
      setRemovedTransfer(confirmingTransferRemoval);
      onLedgerChange(result.ledger);
      focusHistoryElement("removed-transfer-correction");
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
    setCategoryIdState(transaction.category_id ?? (transaction.kind === "expense" ? "other" : ""));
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
    const focusedHistoryIndex = activeTransactionId
      ? historyItems.findIndex((item) =>
        `${item.kind === "transaction" ? item.transaction.kind : "transfer"}:${item.id}` === activeTransactionId,
      )
      : -1;
    const historyVisibleCount = historyPage.accountId === account.id && historyPage.filter === historyFilter
      ? historyPage.count
      : historyPageSize;
    const visibleHistoryCount = Math.max(historyVisibleCount, focusedHistoryIndex + 1);
    const visibleHistoryItems = historyItems.slice(0, visibleHistoryCount);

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
        {error && !confirmingLog && !loggingIncome ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <View style={styles.balanceSummary}>
          <Text style={styles.label}>Current balance</Text>
          <Text style={styles.balance} accessibilityLabel={balancesHidden ? "Balance hidden" : undefined}>
            {balancesHidden ? "••••" : formatMoney(account.balance_minor, account.currency_code, account.decimal_places)}
          </Text>
        </View>
        <View style={styles.historyControls}>
          <Text style={styles.label}>Activity</Text>
          <View nativeID="history-status-filter" tabIndex={-1} accessibilityRole="group" accessibilityLabel="Filter activity" style={styles.categories}>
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
                onPress={() => {
                  setHistoryPage({ accountId: account.id, filter, count: historyPageSize });
                  setHistoryFilter(filter);
                }}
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
            {visibleHistoryItems.map((item) => item.kind === "transaction" ? (() => {
                const transaction = item.transaction;
                const categoryLabel = transaction.category_label ?? "Income";
                const amountLabel = formatMoney(
                  transaction.amount_minor,
                  account.currency_code,
                  account.decimal_places,
                );
                return (
                  <View key={transaction.kind + ":" + transaction.id} nativeID={"history-entry-" + transaction.kind + ":" + transaction.id} tabIndex={-1} style={styles.entry}>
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
                      {transaction.kind === "income" ? "+" : "−"}{amountLabel} {account.currency_code}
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
                        <ActionIcon name="edit" />
                      </Pressable>
                      {transaction.planned ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Log ${transaction.note || categoryLabel}`}
                          nativeID={"log-trigger-" + transaction.kind + ":" + transaction.id}
                          onPress={() => {
                            setError("");
                            if (transaction.kind === "income") {
                              setLoggingIncome(transaction);
                              setActualIncomeAmount("");
                            } else setConfirmingLog(transaction);
                            focusPlannedConfirmation();
                          }}
                          style={styles.actionButton}
                        >
                          <ActionLabel icon="check"><Text style={styles.actionText}>Log</Text></ActionLabel>
                        </Pressable>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${transaction.note || categoryLabel}`}
                        onPress={() => { setConfirmingDelete(transaction); setError(""); }}
                        style={styles.actionButton}
                      >
                        <ActionIcon name="delete" color="var(--kuwi-error-fg)" />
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
                      Out from {item.transfer.from_account_name}: −{formatMoney(item.transfer.amount_minor, item.transfer.from_currency_code, item.transfer.from_decimal_places)} {item.transfer.from_currency_code}
                      {" · in to "}
                      {item.transfer.to_account_name}: +{formatMoney(item.transfer.received_amount_minor, item.transfer.to_currency_code, item.transfer.to_decimal_places)} {item.transfer.to_currency_code}
                    </Text>
                    {item.transfer.from_currency_code !== item.transfer.to_currency_code ? (
                      <Text style={styles.meta}>
                        Rate: 1 {item.transfer.from_currency_code} = {item.transfer.exchange_rate} {item.transfer.to_currency_code}
                      </Text>
                    ) : null}
                    {item.transfer.fee_amount_minor > 0 ? (
                      <Text style={styles.meta}>
                        Fee out: −{formatMoney(item.transfer.fee_amount_minor, item.transfer.from_currency_code, item.transfer.from_decimal_places)} {item.transfer.from_currency_code}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.entryAmount}>
                    {item.transfer.direction === "outgoing" ? "−" : "+"}{formatMoney(
                      item.transfer.direction === "outgoing" ? item.transfer.amount_minor : item.transfer.received_amount_minor,
                      item.transfer.direction === "outgoing" ? item.transfer.from_currency_code : item.transfer.to_currency_code,
                      item.transfer.direction === "outgoing" ? item.transfer.from_decimal_places : item.transfer.to_decimal_places,
                    )} {item.transfer.direction === "outgoing" ? item.transfer.from_currency_code : item.transfer.to_currency_code}
                  </Text>
                </View>
                <View style={styles.entryActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove transfer between ${item.transfer.from_account_name} and ${item.transfer.to_account_name}`}
                    onPress={() => { setConfirmingTransferRemoval(item.transfer); setError(""); }}
                    style={styles.actionButton}
                  >
                    <ActionLabel icon="delete" color="var(--kuwi-error-fg)"><Text style={styles.deleteText}>Remove transfer</Text></ActionLabel>
                  </Pressable>
                </View>
              </View>
            ))}
            {visibleHistoryCount < historyItems.length ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setHistoryPage({
                  accountId: account.id,
                  filter: historyFilter,
                  count: Math.min(visibleHistoryCount + historyPageSize, historyItems.length),
                })}
                style={styles.back}
              >
                <ActionLabel icon="down"><Text style={styles.backText}>Show older entries</Text></ActionLabel>
              </Pressable>
            ) : null}
          </ScrollView>
        )}
        {removedTransfer ? (
          <View accessibilityRole="status" style={styles.confirmation}>
            <Text style={styles.label}>Transfer and linked fee removed.</Text>
            <Pressable
              accessibilityRole="button"
              nativeID="removed-transfer-correction"
              onPress={() => onCorrectTransfer?.(removedTransfer.from_account_id)}
              style={styles.saveButton}
            >
              <ActionLabel icon="transfer" color="var(--kuwi-accent-on)"><Text style={styles.saveText}>Record corrected transfer</Text></ActionLabel>
            </Pressable>
          </View>
        ) : null}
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
          <View nativeID="planned-log-confirmation" tabIndex={-1} accessibilityRole="group" accessibilityLabel="Confirm planned expense" style={styles.confirmation}>
            <Text style={styles.label}>Log this expense?</Text>
            <Text style={styles.copy}>
              Post {formatMoney(confirmingLog.amount_minor, account.currency_code, account.decimal_places)} {account.currency_code} from {account.name} on {confirmingLog.date > today ? today : confirmingLog.date}. This changes the balance now.
            </Text>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <View style={styles.entryActions}>
              <Pressable accessibilityRole="button" onPress={() => { setConfirmingLog(null); focusHistoryElement("log-trigger-expense:" + confirmingLog.id); }} style={styles.actionButton}>
                <Text style={styles.actionText}>Cancel log</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => void logPlanned(confirmingLog)} style={styles.saveButton}>
                <Text style={styles.saveText}>{saving ? "Logging…" : "Confirm log expense"}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {loggingIncome ? (
          <View nativeID="planned-log-confirmation" tabIndex={-1} accessibilityRole="group" accessibilityLabel="Confirm planned income" style={styles.confirmation}>
            <Text style={styles.label}>Actual income amount ({loggingIncomeAccount?.currency_code ?? currency})</Text>
            <Text style={styles.copy}>
              Post the amount received to {loggingIncomeAccount?.name ?? "this wallet"} on {loggingIncome.date > today ? today : loggingIncome.date}.
            </Text>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <TextInput
              accessibilityLabel="Actual income amount"
              value={actualIncomeAmount}
              onChangeText={setActualIncomeAmount}
              keyboardType="decimal-pad"
              placeholder="0"
              style={styles.input}
            />
            <View style={styles.entryActions}>
              <Pressable accessibilityRole="button" onPress={() => { setLoggingIncome(null); focusHistoryElement("log-trigger-income:" + loggingIncome.id); }} style={styles.actionButton}>
                <Text style={styles.actionText}>Cancel log</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={confirmIncomeLog} style={styles.saveButton}>
                <Text style={styles.saveText}>{saving ? "Logging…" : "Confirm log income"}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        <Modal transparent visible={Boolean(confirmingTransferRemoval)} animationType="fade" onRequestClose={() => setConfirmingTransferRemoval(null)}>
          <View style={styles.removeTransferOverlay}>
            <View
              nativeID="remove-transfer-dialog"
              accessibilityRole="dialog"
              accessibilityLabel="Remove transfer confirmation"
              accessibilityViewIsModal
              aria-modal={true}
              tabIndex={-1}
              style={styles.removeTransferDialog}
            >
              <Text accessibilityRole="header" style={styles.label}>Remove this transfer?</Text>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              {confirmingTransferRemoval ? (() => {
                const transfer = confirmingTransferRemoval;
                const source = ledger.accounts.find((candidate) => candidate.id === transfer.from_account_id);
                const destination = ledger.accounts.find((candidate) => candidate.id === transfer.to_account_id);
                const sourceAmount = transfer.amount_minor + transfer.fee_amount_minor;
                return (
                  <>
                    <Text style={styles.copy}>
                      {source?.type === "credit" ? "Amount owed decreases by" : "Balance increases by"} {formatMoney(sourceAmount, transfer.from_currency_code, transfer.from_decimal_places)} {transfer.from_currency_code} in {transfer.from_account_name}.
                    </Text>
                    <Text style={styles.copy}>
                      Balance decreases by {formatMoney(transfer.received_amount_minor, transfer.to_currency_code, transfer.to_decimal_places)} {transfer.to_currency_code} in {transfer.to_account_name}.
                    </Text>
                    {transfer.fee_amount_minor > 0 ? (
                      <Text style={styles.copy}>The linked fee of {formatMoney(transfer.fee_amount_minor, transfer.from_currency_code, transfer.from_decimal_places)} {transfer.from_currency_code} will be removed with the transfer.</Text>
                    ) : null}
                    {!source || !destination ? <Text accessibilityRole="alert" style={styles.error}>One of the transfer accounts is unavailable.</Text> : null}
                  </>
                );
              })() : null}
              <View style={styles.entryActions}>
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => setConfirmingTransferRemoval(null)} style={styles.actionButton}>
                  <Text style={styles.actionText}>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => void confirmRemoveTransfer()} style={styles.deleteButton}>
                  <Text style={styles.deleteText}>{saving ? "Removing…" : "Remove transfer"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  const categories = isIncome
    ? [{ id: "", label: "No category" }, ...ledger.income_categories]
    : ledger.expense_categories;
  const recentExpenseCategories = !isIncome
    ? [...new Set(ledger.transactions
      .filter((transaction) => transaction.kind === "expense" && !transaction.transfer_id)
      .sort((left, right) => right.created_at.localeCompare(left.created_at))
      .map((transaction) => transaction.category_id)
      .filter((id): id is string => Boolean(id)))]
      .map((id) => categories.find((category) => category.id === id))
      .filter((category): category is (typeof categories)[number] => Boolean(category))
      .slice(0, 5)
    : [];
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
    setCategoryIdState(activeMode === "expense" ? "other" : "");
    setModeCategoryIds({ expense: "other", income: "" });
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
      <ActionLabel icon="check" color="var(--kuwi-accent-on)"><Text style={styles.saveText}>{saveLabel}</Text></ActionLabel>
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
            <Pressable nativeID={label === "Wallet" ? "quick-entry-wallet-trigger" : undefined} key={label} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={() => setQuickPicker(picker)} style={styles.quickRow}>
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
              if (!isIncome) return;
              setQuickMode("expense");
              setCategoryIdState(modeCategoryIds.expense);
              setError("");
              setFieldError(null);
              onModeChange?.("expense", accountId);
            }}
            style={[styles.entryMode, !isIncome && styles.entryModeSelected]}
          >
            <ActionLabel icon="expense"><Text style={[styles.entryModeText, !isIncome && styles.entryModeTextSelected]}>Money out</Text></ActionLabel>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isIncome }}
            aria-pressed={isIncome}
            onPress={() => {
              if (isIncome) return;
              setCategoryIdState(modeCategoryIds.income);
              setQuickMode("income");
              setError("");
              setFieldError(null);
              onModeChange?.("income", accountId);
            }}
            style={[styles.entryMode, isIncome && styles.entryModeSelected]}
          >
            <ActionLabel icon="income"><Text style={[styles.entryModeText, isIncome && styles.entryModeTextSelected]}>Money in</Text></ActionLabel>
          </Pressable>
          {onOpenTransfer ? (
            <Pressable accessibilityRole="button" onPress={() => onOpenTransfer(accountId)} style={styles.entryMode}>
              <ActionLabel icon="transfer"><Text style={styles.entryModeText}>Transfer</Text></ActionLabel>
            </Pressable>
          ) : null}
        </View>
        {isIncome && entryAccounts.length === 0 ? (
          <Text accessibilityRole="alert" style={styles.error}>Add a debit or credit account in Wallet to record money in.</Text>
        ) : null}
        {isIncome && activeAccount.type === "assets" && entryAccounts.length > 0 ? (
          <Text style={styles.hint}>Assets wallets cannot receive income. Choose a Debit or Credit wallet here before saving.</Text>
        ) : null}
        {plannedNotice ? <Text style={styles.hint}>{plannedNotice}</Text> : null}
        {noteExpanded ? (
          <>
            <Text style={styles.label}>Note (optional)</Text>
            <TextInput accessibilityLabel={isIncome ? "Income note" : "Expense note"} value={note} onChangeText={setNote} placeholder="Add a note" style={styles.input} />
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setNoteExpanded(true)} style={styles.addNote}>
            <ActionLabel icon="add"><Text style={styles.backText}>Add note (optional)</Text></ActionLabel>
          </Pressable>
        )}
        {/* Keep Save outside the scroll container so it can follow the visual viewport. */}
        {typeof document === "undefined" ? saveButton : createPortal(saveButton, document.body)}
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
                    setQuickPicker(null);
                    if (amount && candidate.currency_code !== activeAccount.currency_code) setPendingWallet(candidate);
                    else chooseWallet(candidate, false);
                  }} style={[styles.pickerOption, candidate.id === activeAccount.id && styles.pickerOptionSelected]}>
                    <Text style={styles.categoryText}>{candidate.name} · {candidate.currency_code}</Text>
                    <Text style={styles.accountChoiceBalance}>{balancesHidden ? "Balance hidden" : formatMoney(candidate.balance_minor, candidate.currency_code, candidate.decimal_places)}</Text>
                  </Pressable>
                )) : null}
                {quickPicker === "category" ? <>
                  {recentExpenseCategories.length ? (
                    <>
                      <Text style={styles.pickerSectionTitle}>Recent</Text>
                      {recentExpenseCategories.map((category) => (
                        <Pressable key={`recent:${category.id}`} accessibilityRole="button" accessibilityState={{ selected: category.id === categoryId }} aria-pressed={category.id === categoryId} onPress={() => {
                          chooseCategory(category.id);
                          setQuickPicker(null);
                        }} style={[styles.pickerOption, category.id === categoryId && styles.pickerOptionSelected]}>
                          <Text style={styles.categoryText}>{category.label}</Text>
                        </Pressable>
                      ))}
                      <Text style={styles.pickerSectionTitle}>All categories</Text>
                    </>
                  ) : null}
                  {categories.map((category) => (
                    <Pressable key={category.id || "no-category"} accessibilityRole="button" accessibilityState={{ selected: category.id === categoryId }} aria-pressed={category.id === categoryId} onPress={() => {
                      chooseCategory(category.id);
                      setQuickPicker(null);
                    }} style={[styles.pickerOption, category.id === categoryId && styles.pickerOptionSelected]}>
                      <Text style={styles.categoryText}>{category.label}</Text>
                    </Pressable>
                  ))}
                </> : null}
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
        <Modal transparent visible={Boolean(pendingWallet)} animationType="fade" onRequestClose={() => setPendingWallet(null)}>
          <View style={styles.pickerOverlay}>
            <View
              nativeID="quick-wallet-currency-dialog"
              accessibilityRole="dialog"
              accessibilityLabel="Confirm wallet currency change"
              accessibilityViewIsModal
              aria-modal={true}
              tabIndex={-1}
              style={styles.currencyConfirm}
            >
              <Text accessibilityRole="header" style={styles.pickerTitle}>Change the amount currency?</Text>
              <Text style={styles.copy}>
                Your amount is entered in {activeAccount.currency_code}. {pendingWallet?.name} uses {pendingWallet?.currency_code}. Keep the digits in {pendingWallet?.currency_code}, or clear them and enter a new amount.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => pendingWallet && chooseWallet(pendingWallet, false)} style={styles.pickerDone}>
                <Text style={styles.pickerDoneText}>Keep amount in {pendingWallet?.currency_code}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => pendingWallet && chooseWallet(pendingWallet, true)} style={styles.pickerOption}>
                <Text style={styles.categoryText}>Clear and re-enter amount</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setPendingWallet(null)} style={styles.pickerOption}>
                <Text style={styles.categoryText}>Cancel</Text>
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
            onPress={() => chooseCategory(category.id)}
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
  entryMode: { flex: 1, alignItems: "center", minHeight: 48, justifyContent: "center", paddingHorizontal: 2, borderWidth: 1, borderColor: "var(--kuwi-input-border)", borderRadius: 14, backgroundColor: "var(--kuwi-surface)" },
  entryModeSelected: { borderWidth: 2, borderColor: sage, backgroundColor: "var(--kuwi-selected)" },
  entryModeText: { flexShrink: 1, textAlign: "center", color: ink, fontSize: 14, fontWeight: "600" },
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
  addNote: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  pickerOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "color-mix(in srgb, var(--kuwi-ink) 42%, transparent)" },
  pickerSheet: { maxHeight: "78%", gap: 10, padding: 22, paddingBottom: "max(22px, env(safe-area-inset-bottom))", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: "var(--kuwi-page)" },
  currencyConfirm: { width: "100%", maxWidth: 440, alignSelf: "center", padding: 22, gap: 12, borderRadius: 22, backgroundColor: "var(--kuwi-page)" },
  pickerOptions: { flex: 1, minHeight: 0 },
  pickerOptionsContent: { gap: 10 },
  pickerTitle: { color: ink, fontSize: 21, lineHeight: 27, fontWeight: "800" },
  pickerSectionTitle: { color: "var(--kuwi-secondary-text)", fontSize: 13, lineHeight: 19, fontWeight: "700", paddingTop: 6 },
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
  removeTransferOverlay: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "color-mix(in srgb, var(--kuwi-ink) 42%, transparent)" },
  removeTransferDialog: { width: "100%", maxWidth: 480, alignSelf: "center", gap: 12, padding: 22, borderRadius: 22, backgroundColor: "var(--kuwi-page)" },
});

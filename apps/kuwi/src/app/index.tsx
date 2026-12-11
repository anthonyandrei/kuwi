import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type ScrollViewInstance,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from "react-native-reanimated";
import {
  closeDatabase,
  database,
  type Account,
  type BackupReview,
  type HomeDashboard,
  type TransactionLedger,
  type ProductBackup,
  type BudgetState,
  type Setup,
} from "../storage/client";
import { TransactionWorkspace, clearTransactionDrafts } from "../transactions/TransactionWorkspace";
import { TransferWorkspace, clearTransferDrafts } from "../transfers/TransferWorkspace";
import { BudgetWorkspace, clearBudgetDrafts } from "../budgets/BudgetWorkspace";
import { AllActivityWorkspace, HomeWorkspace } from "../home/HomeWorkspace";
import { KoalaMascot, KoalaPeek } from "../home/KoalaMascot";
import { readWalletBalancesHidden, saveWalletBalancesHidden, WalletWorkspace } from "../wallet/WalletWorkspace";
import { SettingsWorkspace } from "../settings/SettingsWorkspace";
import { ActionIcon, ActionLabel, type ActionIconName, ActionConfirmation, BackButton, FormHeader, SuccessToast } from "../ui/ScreenControls";
import { useDialogFocus } from "../ui/dialogFocus";
import { useRadioGroupKeyboardNavigation } from "../ui/radioGroupKeyboard";
import { userFacingFailure } from "../ui/feedback";
const currencies = [
  ["PHP", "Philippine Peso"],
  ["USD", "US Dollar"],
  ["EUR", "Euro"],
  ["GBP", "British Pound"],
  ["JPY", "Japanese Yen"],
  ["TWD", "New Taiwan Dollar"],
];
const pageBackground = "var(--kuwi-page)",
  ink = "var(--kuwi-ink)",
  accentButton = "var(--kuwi-accent-button)",
  accentText = "var(--kuwi-accent-text)";

/** Draw a compact icon for the main tabs and their selected state.
 * @param name - Main workspace or add-action icon to render.
 * @param selected - Whether to use the selected tab color.
 */
function NavigationIcon({
  name,
  selected = false,
}: {
  name: "home" | "activity" | "wallet" | "budgets" | "add";
  selected?: boolean;
}) {
  const stroke = name === "add" ? "var(--kuwi-accent-on)" : selected ? accentText : "var(--kuwi-secondary-text)";
  const paths = {
    home: "M3 10 12 3l9 7M5.5 9v11h13V9M9.5 20v-7h5v7",
    activity: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
    wallet: "M4 7a2 2 0 0 1 2-2h14v14H6a2 2 0 0 1-2-2zM4 8h16",
    budgets: "M12 3a9 9 0 1 0 9 9M12 7v5l3 2",
    add: "M12 5v14M5 12h14",
  };
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={paths[name]}
        fill="none"
        stroke={stroke}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {name === "wallet" ? <Circle cx={16} cy={13} r={1} fill={stroke} /> : null}
    </Svg>
  );
}

/** Return fraction digits for the currencies currently offered by Kuwi. */
function decimalPlaces(currency: string) {
  return currency === "JPY" ? 0 : 2;
}

/** Convert stored minor units into editable decimal text without rounding. */
function amountText(amountMinor: number, currency: string) {
  const scale = 10 ** decimalPlaces(currency);
  const whole = Math.floor(amountMinor / scale).toString();
  if (scale === 1) return whole;
  return `${whole}.${(amountMinor % scale).toString().padStart(2, "0")}`;
}

/** Parse nonnegative decimal text into safe integer minor units, or return null if invalid. */
function amountMinor(text: string, currency: string) {
  const digits = decimalPlaces(currency);
  const expression = digits === 0 ? /^\d+$/ : /^\d+(\.\d{0,2})?$/;
  if (!expression.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const amount = Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

/** Apply the recovered web input behavior: strip signs and truncate excess decimals. */
function cleanAmountInput(text: string, currency: string) {
  const digits = decimalPlaces(currency);
  const pieces = text.replace(/[^\d.]/g, "").split(".");
  const whole = pieces[0] || "0";
  if (digits === 0 || pieces.length === 1) return whole;
  return `${whole}.${pieces.slice(1).join("").slice(0, digits)}`;
}

/** Format stored minor units for account display using the selected currency's precision. */
function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
  }).format(amount / 10 ** decimalPlaces(currency));
}

/** Read the URL parameters that identify a workspace location.
 * @param search - Query string from the current browser location.
 * @returns Route values, defaulting to Home when no view is present.
 */
function routeFromLocation(search: string) {
  const params = new URLSearchParams(search);
  return {
    view: params.get("view") ?? "home",
    accountId: params.get("accountId") ?? undefined,
    mode: params.get("mode") ?? undefined,
    transactionId: params.get("transactionId") ?? undefined,
  };
}

type AccountForm = { mode: "create" } | { mode: "edit"; account: Account };
type AccountFormValues = {
  name: string;
  type: Account["type"];
  currency: string;
  balance: string;
  creditLimit: string;
  creditOwedEnabled: boolean;
};
type AppRoute = { view: string; accountId?: string; mode?: string; transactionId?: string };

/** Keep one local database owner while rendering navigable finance and recovery workspaces. */
export default function Home() {
  useRadioGroupKeyboardNavigation();
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const route = useLocalSearchParams<{ view?: string; accountId?: string; mode?: string; transactionId?: string }>();
  const [activeRoute, setActiveRoute] = useState<AppRoute>(() => ({
    view: route.view ?? "home",
    accountId: route.accountId,
    mode: route.mode,
    transactionId: route.transactionId,
  }));
  const routeView = activeRoute.view;
  const routeKey = `${activeRoute.view}:${activeRoute.accountId ?? ""}:${activeRoute.mode ?? ""}:${activeRoute.transactionId ?? ""}`;
  const scrollKey = routeView === "accounts" ? "wallet"
    : routeView === "account" ? `account:${activeRoute.accountId ?? ""}`
      : ["home", "activity", "budgets"].includes(routeView) ? routeView
        : routeKey;
  const hydratedRoute = useRef<string | null>(null);
  const initialRoute = useRef(activeRoute);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const scrollPositions = useRef(new Map<string, number>());
  const currentScrollKey = useRef(scrollKey);
  const pendingScrollRestore = useRef<{ key: string; y: number } | null>(null);
  const scrollContentHeight = useRef(0);
  const [saved, setSaved] = useState<Setup | null>(null),
    [phase, setPhase] = useState("loading");
  const [name, setName] = useState(""),
    [account, setAccount] = useState("Cash"),
    [amount, setAmount] = useState("0");
  const [currency, setCurrency] = useState("PHP");
  const [calculator, setCalculator] = useState(false);
  const [intro, setIntro] = useState(0);
  const [step, setStep] = useState(0),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const [openDiagnostic, setOpenDiagnostic] = useState("");
  const [accountForm, setAccountForm] = useState<AccountForm | null>(null);
  const [accountFieldError, setAccountFieldError] = useState<{
    field: "name" | "balance" | "limit";
    message: string;
  } | null>(null);
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState<Account["type"]>("debit");
  const [accountCurrency, setAccountCurrency] = useState("PHP");
  const [accountBalance, setAccountBalance] = useState("0");
  const [creditLimit, setCreditLimit] = useState("0");
  const [creditOwedEnabled, setCreditOwedEnabled] = useState(false);
  const [operation, setOperation] = useState<{ key: string; id: string } | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [transactionLedger, setTransactionLedger] = useState<TransactionLedger | null>(null);
  const [homeDashboard, setHomeDashboard] = useState<HomeDashboard | null>(null);
  const [historyReturnRoute, setHistoryReturnRoute] = useState<AppRoute>({ view: "account" });
  const [balancesHidden, setBalancesHidden] = useState(readWalletBalancesHidden);
  const [savedActivity, setSavedActivity] = useState<{ id: string; message: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [quickEntry, setQuickEntry] = useState(false);
  const quickEntryReturnView = useRef<{ view: string; accountId?: string }>({ view: "home" });
  const [quickTransferReturnAccount, setQuickTransferReturnAccount] = useState<string>();
  const [transactionMode, setTransactionMode] = useState<"expense" | "income" | "history" | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [budgetState, setBudgetState] = useState<BudgetState | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetFormOpen, setBudgetFormOpen] = useState(false);
  const wasBudgetFormOpen = useRef(false);
  const [backupCandidate, setBackupCandidate] = useState<{
    name: string;
    backup: unknown;
    details: BackupReview;
  } | null>(null);
  const [dataManagementOpen, setDataManagementOpen] = useState(false);
  const [restoreConfirming, setRestoreConfirming] = useState(false);
  const [accountFormInitial, setAccountFormInitial] = useState<AccountFormValues | null>(null);
  const editAccountRef = useRef<((account?: Account, navigate?: boolean) => void) | null>(null);
  useDialogFocus(calculator, "opening-balance-dialog", () => setCalculator(false));

  /** Update the active workspace and its URL without mounting another database owner.
   * Browser changes use the History API; native routing receives the same parameters.
   * @param view - Workspace route name.
   * @param accountId - Optional account referenced by the route.
   * @param mode - Optional entry or history mode.
   * @param transactionId - Optional transaction selected for editing.
   * @param replace - Replace the current browser entry instead of pushing one.
   * @param resetStack - When replacing, start a fresh Kuwi route stack.
   */
  const writeRoute = useCallback((view: string, accountId?: string, mode?: string, transactionId?: string, replace = false, resetStack = false) => {
    const nextRoute = { view, accountId, mode, transactionId };
    setActiveRoute(nextRoute);
    if (typeof window === "undefined") {
      router.setParams({
        view,
        ...(accountId ? { accountId } : {}),
        ...(mode ? { mode } : {}),
        ...(transactionId ? { transactionId } : {}),
      });
      return;
    }
    const url = new URL(window.location.href);
    for (const key of ["view", "accountId", "mode", "transactionId"]) url.searchParams.delete(key);
    url.searchParams.set("view", view);
    if (accountId) url.searchParams.set("accountId", accountId);
    if (mode) url.searchParams.set("mode", mode);
    if (transactionId) url.searchParams.set("transactionId", transactionId);
    const state = { ...(window.history.state ?? {}), kuwiRoute: true };
    if (replace) {
      const stack = (state.kuwiStack as AppRoute[] | undefined) ?? [];
      const nextStack = resetStack ? [nextRoute] : stack.length ? [...stack.slice(0, -1), nextRoute] : [nextRoute];
      window.history.replaceState({ ...state, kuwiStack: nextStack, kuwiDepth: nextStack.length - 1 }, "", url);
    } else {
      const stack = (state.kuwiStack as AppRoute[] | undefined) ?? [activeRoute];
      const nextStack = [...stack, nextRoute];
      window.history.pushState({ ...state, kuwiStack: nextStack, kuwiDepth: nextStack.length - 1 }, "", url);
    }
  }, [activeRoute, router]);

  /** Add a browser history entry for the requested workspace.
   * @param view - Workspace route name.
   * @param accountId - Optional account referenced by the route.
   * @param mode - Optional entry or history mode.
   * @param transactionId - Optional transaction selected for editing.
   */
  const pushView = useCallback((view: string, accountId?: string, mode?: string, transactionId?: string) => {
    writeRoute(view, accountId, mode, transactionId);
  }, [writeRoute]);

  /** Replace the current URL after a fallback or completed form.
   * @param view - Workspace route name.
   * @param accountId - Optional account referenced by the route.
   * @param mode - Optional entry or history mode.
   * @param transactionId - Optional transaction selected for editing.
   * @param resetStack - Clear previous Kuwi route references when true.
   */
  const replaceView = useCallback((view: string, accountId?: string, mode?: string, transactionId?: string, resetStack = false) => {
    writeRoute(view, accountId, mode, transactionId, true, resetStack);
  }, [writeRoute]);

  /** Return to the nearest matching prior workspace or replace the URL when none exists.
   * @param view - Workspace to return to.
   * @param accountId - Account that must match the target route, when applicable.
   */
  const backTo = useCallback((view: string, accountId?: string) => {
    if (typeof window === "undefined") return replaceView(view, accountId);
    const stack = window.history.state?.kuwiStack as AppRoute[] | undefined;
    const currentIndex = (stack?.length ?? 0) - 1;
    let targetIndex = -1;
    for (let index = currentIndex - 1; index >= 0; index -= 1) {
      const item = stack?.[index];
      if (item?.view === view && item.accountId === accountId) {
        targetIndex = index;
        break;
      }
    }
    if (targetIndex >= 0 && targetIndex < currentIndex) window.history.go(targetIndex - currentIndex);
    else replaceView(view, accountId);
  }, [replaceView]);
  /**
   * Reopen the worker and read canonical setup, updating saved data and phase.
   * Resolves after startup succeeds or its failure is displayed; callers reset
   * loading/error state before an explicit retry.
   * @returns Resolves after setup is loaded or a read failure is displayed.
   */
  function load() {
    return closeDatabase()
      .then(() => database("state"))
      .then(
        (state) => {
          setSaved(state as Setup | null);
          setError("");
          setOpenDiagnostic("");
          setPhase("ready");
        },
        (failure: Error) => {
          setError(userFacingFailure(failure, "open"));
          setOpenDiagnostic(failure instanceof Error ? failure.message : String(failure));
          setPhase("error");
        },
      );
  }
  useEffect(() => {
    void load();
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker
        .register("/sw.js")
        .catch(() =>
          setError("Offline caching failed. Stay online and reload to retry."),
        );
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  const announceSaved = useCallback((id: string, message: string) => {
    setSavedActivity({ id, message });
    setToast(message);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.history.state?.kuwiRoute) {
      window.history.replaceState(
        { ...(window.history.state ?? {}), kuwiRoute: true, kuwiDepth: 0, kuwiStack: [initialRoute.current] },
        "",
        window.location.href,
      );
    }
    const syncRoute = () => setActiveRoute(routeFromLocation(window.location.search));
    window.addEventListener("popstate", syncRoute);
    return () => window.removeEventListener("popstate", syncRoute);
  }, []);

  /** Rehydrate route state after browser Back, Forward, or a supported direct URL. */
  useEffect(() => {
    if (!saved || hydratedRoute.current === routeKey) return;
    hydratedRoute.current = routeKey;
    const currentSaved = saved;
    const frame = requestAnimationFrame(() => {
      const account = currentSaved.accounts.find((item) => item.id === activeRoute.accountId);
      const view = activeRoute.view;
      const supportedViews = [
        "home", "activity", "accounts", "account", "settings", "new-account", "edit-account", "expense", "income",
        "history", "transaction-edit", "quick-entry", "transfer", "budgets", "data-management",
        "backup-review",
      ];
      if (!supportedViews.includes(view)) {
        replaceView("accounts");
        return;
      }
      const accountViews = ["account", "edit-account", "expense", "income", "history", "transaction-edit", "quick-entry", "transfer"];
      setSelectedAccount(accountViews.includes(view) ? account ?? null : null);
      setQuickEntry(view === "quick-entry");
      if (view === "home" || view === "activity") {
        void database<HomeDashboard | null>("dashboard")
          .then((dashboard) => setHomeDashboard(dashboard))
          .catch((failure: Error) => setError(userFacingFailure(failure, "open")));
      }
      if (!["accounts", "account", "new-account", "edit-account"].includes(view)) {
        setTransactionMode(null);
      }
      setTransferOpen(false);
      setBudgetOpen(false);
      setDataManagementOpen(false);

      if (accountViews.includes(view) && !account) {
        replaceView("accounts");
      } else if (["expense", "income", "history", "transaction-edit", "quick-entry"].includes(view) && account) {
        const mode = view === "transaction-edit" ? "history" : view === "quick-entry"
          ? activeRoute.mode === "income" ? "income" : "expense"
          : view as "expense" | "income" | "history";
        setTransactionMode(mode);
        void database<TransactionLedger>("ledger", { accountId: account.id }).then(setTransactionLedger).catch((failure: Error) => setError(userFacingFailure(failure, "open")));
      } else if (view === "transfer" && account) {
        setTransferOpen(true);
      } else if (view === "budgets") {
        setBudgetOpen(true);
        void database<BudgetState>("budgetState").then(setBudgetState).catch((failure: Error) => setError(userFacingFailure(failure, "open")));
      } else if (view === "data-management") {
        setDataManagementOpen(true);
      } else if (view === "backup-review" && !backupCandidate) {
        setDataManagementOpen(true);
        replaceView("data-management");
      } else if (view === "edit-account" && account && !accountForm) {
        editAccountRef.current?.(account, false);
      } else if (view === "new-account" && !accountForm) {
        editAccountRef.current?.(undefined, false);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [routeKey, saved, activeRoute.accountId, activeRoute.mode, activeRoute.view, accountForm, backupCandidate, replaceView]);

  useEffect(() => {
    currentScrollKey.current = scrollKey;
    const y = scrollPositions.current.get(scrollKey) ?? 0;
    pendingScrollRestore.current = y > 0 ? { key: scrollKey, y } : null;
    scrollContentHeight.current = 0;
    if (y === 0) scrollRef.current?.scrollTo({ y: 0, animated: false });
    const firstFrame = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const target = pendingScrollRestore.current;
        if (!target || target.key !== currentScrollKey.current || scrollContentHeight.current <= target.y) return;
        scrollRef.current?.scrollTo({ y: target.y, animated: false });
        pendingScrollRestore.current = null;
      });
    });
    return () => cancelAnimationFrame(firstFrame);
  }, [scrollKey]);

  useEffect(() => {
    if (!saved) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== document.body && document.activeElement !== document.documentElement) return;
      const heading = document.getElementById("route-heading");
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [routeKey, saved, selectedAccount, transactionLedger, budgetState, accountForm, backupCandidate, dataManagementOpen, transferOpen]);

  /** Open a clean creation form or populate the editor from the selected account.
   * @param account - Account to edit; omitted to create an account.
   * @param navigate - Whether to add the corresponding workspace location.
   */
  function editAccount(account?: Account, navigate = true) {
    setError("");
    setAccountFieldError(null);
    setOperation(null);
    if (account) {
      setAccountForm({ mode: "edit", account });
      setAccountFormInitial({
        name: account.name,
        type: account.type,
        currency: account.currency_code,
        balance: amountText(account.balance_minor, account.currency_code),
        creditLimit: account.credit_limit_minor === null ? "0" : amountText(account.credit_limit_minor, account.currency_code),
        creditOwedEnabled: account.balance_minor > 0,
      });
      setAccountName(account.name);
      setAccountType(account.type);
      setAccountCurrency(account.currency_code);
      setAccountBalance(amountText(account.balance_minor, account.currency_code));
      setCreditLimit(
        account.credit_limit_minor === null
          ? "0"
          : amountText(account.credit_limit_minor, account.currency_code),
      );
      setCreditOwedEnabled(account.balance_minor > 0);
      if (navigate) pushView("edit-account", account.id);
      return;
    }
    setAccountForm({ mode: "create" });
    setAccountFormInitial({
      name: "",
      type: "debit",
      currency: saved?.preferred_currency || "PHP",
      balance: "0",
      creditLimit: "0",
      creditOwedEnabled: false,
    });
    setAccountName("");
    setAccountType("debit");
    setAccountCurrency(saved?.preferred_currency || "PHP");
    setAccountBalance("0");
    setCreditLimit("0");
    setCreditOwedEnabled(false);
    if (navigate) pushView("new-account");
  }
  useEffect(() => {
    editAccountRef.current = editAccount;
  });

  /**
   * Reuse the current operation ID for an unchanged retry, or create a new one when input changes.
   * @param command - Database write command included in the retry identity.
   * @param payload - Normalized form fields included in the retry identity.
   * @returns The stable ID the database uses to deduplicate this submission.
   */
  function operationId(command: string, payload: object) {
    const key = JSON.stringify([command, payload]);
    if (!operation || operation.key !== key) {
      const next = { key, id: crypto.randomUUID() };
      setOperation(next);
      return next.id;
    }
    return operation.id;
  }

  /**
   * Validate form text, save the account command, and reload committed SQLite state.
   * The operation ID survives a failed response while the normalized content is unchanged.
   * Storage and validation errors stay visible in the form.
   * @returns Resolves after validation, a save attempt, and any required state refresh.
   */
  async function saveAccount() {
    if (!saved || !accountForm) return;
    const name = accountName.trim();
    if (!name) {
      setError("");
      setAccountFieldError({ field: "name", message: "Please enter an account name." });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label="Account name"]')?.focus());
      return;
    }
    const balance = amountMinor(accountBalance, accountCurrency);
    const limit = accountType === "credit" ? amountMinor(creditLimit, accountCurrency) : null;
    if (balance === null) {
      const message = "Enter an amount with at most two decimal places (whole numbers for JPY).";
      setError("");
      setAccountFieldError({ field: "balance", message });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label^="Opening balance"], [aria-label^="Current balance"]')?.focus());
      return;
    }
    if (accountType === "credit" && limit === null) {
      const message = "Enter an amount with at most two decimal places (whole numbers for JPY).";
      setError("");
      setAccountFieldError({ field: "limit", message });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label^="Credit limit"]')?.focus());
      return;
    }
    setAccountFieldError(null);
    const payload = {
      ...(accountForm.mode === "edit" ? { accountId: accountForm.account.id } : {}),
      name,
      type: accountType,
      currency: accountCurrency,
      balanceMinor: accountType === "credit" && !creditOwedEnabled ? 0 : balance,
      ...(accountType === "credit" ? { creditLimitMinor: limit } : {}),
    };
    const command = accountForm.mode === "create" ? "account.create" : "account.update";
    const operationKey = operationId(command, payload);
    setSaving(true);
    setError("");
    try {
      await database(command, { ...payload, operationId: operationKey });
      const state = (await database("state")) as Setup | null;
      setSaved(state);
      if (selectedAccount) {
        setSelectedAccount(
          state?.accounts.find((account) => account.id === selectedAccount.id) ?? null,
        );
      }
      setAccountForm(null);
      setAccountFormInitial(null);
      setOperation(null);
      setToast(accountForm.mode === "create" ? "Account saved." : "Account changes saved.");
      replaceView(
        accountForm.mode === "edit" && selectedAccount ? "account" : "accounts",
        accountForm.mode === "edit" ? selectedAccount?.id : undefined,
      );
    } catch (failure) {
      setError(userFacingFailure(failure, "save"));
    } finally {
      setSaving(false);
    }
  }

  function closeAccountForm() {
    if (!accountForm) return;
    const returnToAccount = accountForm.mode === "edit";
    const accountId = returnToAccount ? accountForm.account.id : undefined;
    setAccountForm(null);
    setAccountFormInitial(null);
    setError("");
    setAccountFieldError(null);
    setOperation(null);
    backTo(returnToAccount ? "account" : "accounts", accountId);
  }
  /**
   * Load the selected account's local ledger before opening an entry or history.
   * @param mode - Workspace view to display after the ledger loads.
   * @returns Resolves after opening the workspace or displaying a storage error.
   * On storage failure, keeps the current screen open and shows the error.
   */
  async function openTransactionWorkspace(mode: "expense" | "income" | "history") {
    if (!selectedAccount) return;
    if (mode === "history") setHistoryReturnRoute({ view: "account", accountId: selectedAccount.id });
    setError("");
    try {
      const ledger = await database<TransactionLedger>("ledger", {
        accountId: selectedAccount.id,
      });
      setTransactionLedger(ledger);
      setTransactionMode(mode);
      pushView(mode, selectedAccount.id, mode);
    } catch (failure) {
      setError(userFacingFailure(failure, "open"));
    }
  }
  /** Load one account ledger before opening a Home shortcut or timeline entry.
   * @param account - Saved account whose ledger will be opened.
   * @param mode - Expense, income, or history workspace to open.
   * @param transactionId - Optional history row to focus after it opens.
   * @returns Resolves after opening the workspace or displaying a storage error.
   */
  async function openAccountWorkspace(account: Account, mode: "expense" | "income" | "history", transactionId?: string) {
    setError("");
    setQuickEntry(false);
    setSelectedAccount(account);
    if (mode === "history") {
      setHistoryReturnRoute({
        view: activeRoute.view,
        ...(activeRoute.accountId ? { accountId: activeRoute.accountId } : {}),
      });
    }
    try {
      const ledger = await database<TransactionLedger>("ledger", { accountId: account.id });
      setTransactionLedger(ledger);
      setTransactionMode(mode);
      pushView(mode, account.id, mode, transactionId);
    } catch (failure) {
      setError(userFacingFailure(failure, "open"));
    }
  }
  /** Read canonical category budgets and derived progress before navigation.
   * @returns Resolves after opening the budget view or displaying a storage error.
   */
  async function openBudgetWorkspace() {
    setSavedActivity(null);
    setError("");
    try {
      const budgets = await database<BudgetState>("budgetState");
      setBudgetState(budgets);
      setBudgetOpen(true);
      pushView("budgets");
    } catch (failure) {
      setError(userFacingFailure(failure, "open"));
    }
  }
  /** Validate onboarding amounts and commit setup through the worker's atomic command. */
  async function finish() {
    const digits = currency === "JPY" ? 0 : 2;
    if (!(digits === 0 ? /^\d+$/ : /^\d+(\.\d{0,2})?$/).test(amount)) {
      setError(
        "Enter an amount with at most two decimal places (whole numbers for JPY).",
      );
      return;
    }
    const [whole, fraction = ""] = amount.split(".");
    const minor =
      Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0"));
    if (!Number.isSafeInteger(minor)) {
      setError("This amount is too large.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const completed = await database<Setup | null>("complete", {
        name,
        account,
        currency,
        amountMinor: minor,
        operationId: "setup:first",
      });
      setSaved(completed);
      setToast("Your account is ready.");
      replaceView("home", undefined, undefined, undefined, true);
    } catch (e) {
      setError(userFacingFailure(e, "save"));
    } finally {
      setSaving(false);
    }
  }
  /** Download the complete v4 snapshot; report export errors in the visible page alert.
   * @returns {Promise<void>} Resolves after the browser download is triggered.
   */
  async function exportBackup() {
    setSaving(true);
    setError("");
    try {
      const backup = await database<ProductBackup>("exportBackup");
      const file = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kuwi-backup-${new Date().toISOString().slice(0, 10)}.kuwi.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setToast("Backup downloaded.");
    } catch (failure) {
      setError(userFacingFailure(failure, "export"));
    } finally {
      setSaving(false);
    }
  }
  /** Parse and validate one selected file, then stage it for review without changing saved data.
   * @param {File} file - User-selected backup contents; extension and MIME type are ignored.
   * @returns {Promise<void>} Resolves after review is staged or validation failure is shown.
   * @throws Validation failures are caught and displayed beside the recovery action.
   */
  async function reviewBackupFile(file: File) {
    setSaving(true);
    setError("");
    try {
      let backup: unknown;
      try {
        backup = JSON.parse(await file.text());
      } catch {
        throw Error("This file is not valid JSON. Choose a Kuwi backup file.");
      }
      const details = await database<BackupReview>("inspectBackup", { backup });
      setBackupCandidate({ name: file.name, backup, details });
      pushView("backup-review");
    } catch (failure) {
      setError(userFacingFailure(failure, "inspect"));
    } finally {
      setSaving(false);
    }
  }
  /** Replace the current ledger after confirmation and clear state tied to the old data.
   * A worker failure leaves the prior ledger intact and displays an error in the review.
   */
  async function confirmBackupRestore() {
    if (!backupCandidate || saving) return;
    setSaving(true);
    setError("");
    try {
      const restored = await database<Setup | null>("restoreBackup", { backup: backupCandidate.backup });
      clearBudgetDrafts();
      clearTransactionDrafts();
      clearTransferDrafts();
      setSaved(restored);
      setSelectedAccount(null);
      setTransactionLedger(null);
      setTransactionMode(null);
      setBudgetState(null);
      setBudgetOpen(false);
      setAccountForm(null);
      setAccountFormInitial(null);
      setBackupCandidate(null);
      setDataManagementOpen(false);
      setRestoreConfirming(false);
      replaceView("accounts", undefined, undefined, undefined, true);
      setToast("Backup restored.");
    } catch (failure) {
      setError(userFacingFailure(failure, "restore"));
    } finally {
      setSaving(false);
    }
  }
  /** Open the system file picker; `accept` is only a hint and content is validated after selection.
   * @returns {void} Starts a restore after the user selects a file; cancellation leaves data unchanged.
   */
  function chooseBackupFile() {
    setError("");
    setBackupCandidate(null);
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = ".json,.kuwi-backup,application/json";
    picker.onchange = () => {
      const file = picker.files?.[0];
      if (file) void reviewBackupFile(file);
    };
    picker.click();
  }
  /** Render a labeled action with a real disabled state during validation or saving. */
  const button = (
    label: string,
    onPress: () => void,
    disabled = false,
    appearance: "primary" | "secondary" = "primary",
    icon?: ActionIconName,
    iconOnly = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={iconOnly ? label : undefined}
      disabled={disabled}
      onPress={onPress}
      style={[appearance === "primary" ? s.button : s.secondaryButton, iconOnly && s.iconOnlyButton, disabled && s.disabled]}
    >
      {iconOnly && icon ? <ActionIcon name={icon} color={appearance === "primary" ? "var(--kuwi-accent-on)" : ink} /> : icon ? (
        <ActionLabel icon={icon} color={appearance === "primary" ? "var(--kuwi-accent-on)" : ink}>
          <Text style={appearance === "primary" ? s.buttonText : s.secondaryButtonText}>{label}</Text>
        </ActionLabel>
      ) : <Text style={appearance === "primary" ? s.buttonText : s.secondaryButtonText}>{label}</Text>}
    </Pressable>
  );
  const mainWorkspace = ["home", "activity", "accounts", "account", "budgets"].includes(routeView);
  const budgetsSelected = routeView === "budgets";
  const directActivityEdit = routeView === "transaction-edit" && activeRoute.mode === "activity";
  const transferFromAccount = activeRoute.mode !== "wallet" && activeRoute.mode !== "quick";
  const dockedForm = ["quick-entry", "transaction-edit", "transfer"].includes(routeView) || (routeView === "budgets" && budgetFormOpen);
  const initialAccountForm = accountFormInitial;
  const accountFormDirty = Boolean(accountForm && initialAccountForm && (
    accountName !== initialAccountForm.name || accountType !== initialAccountForm.type ||
    accountCurrency !== initialAccountForm.currency || accountBalance !== initialAccountForm.balance ||
    creditLimit !== initialAccountForm.creditLimit || creditOwedEnabled !== initialAccountForm.creditOwedEnabled
  ));
  const onBudgetFormStateChange = useCallback((open: boolean) => {
    if (!open && wasBudgetFormOpen.current) {
      scrollPositions.current.set("budgets", 0);
      if (pendingScrollRestore.current?.key === "budgets") pendingScrollRestore.current = null;
      requestAnimationFrame(() => {
        if (currentScrollKey.current === "budgets") scrollRef.current?.scrollTo({ y: 0, animated: false });
      });
    }
    wasBudgetFormOpen.current = open;
    setBudgetFormOpen(open);
  }, []);
  // Mobile keyboards may resize or shift the visual viewport without resizing the page.
  useEffect(() => {
    if (!dockedForm) return;
    const viewport = window.visualViewport;
    const root = document.documentElement;
    function update() {
      if (!viewport) return;
      const previousHeight = Number.parseFloat(root.style.getPropertyValue("--kuwi-form-height")) || viewport.height;
      root.style.setProperty("--kuwi-form-height", `${viewport.height}px`);
      root.style.setProperty("--kuwi-form-top", `${viewport.offsetTop}px`);
      if (viewport.height < previousHeight) {
        requestAnimationFrame(() => {
          const focusedField = document.activeElement;
          if (focusedField instanceof HTMLElement && document.getElementById("main-scroll")?.contains(focusedField)) {
            focusedField.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        });
      }
    }
    function submitFromKeyboard(event: KeyboardEvent) {
      if (event.repeat || event.key !== "Enter" || (!event.ctrlKey && !event.metaKey)) return;
      const openDialog = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"], [role="dialog"]'))
        .some((dialog) => dialog.getClientRects().length > 0 && getComputedStyle(dialog).visibility !== "hidden");
      if (openDialog) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const save = document.getElementById("quick-entry-save");
      if (!save || save.getClientRects().length === 0 || save.getAttribute("aria-disabled") === "true" ||
        (save instanceof HTMLButtonElement && save.disabled)) return;
      event.preventDefault();
      event.stopPropagation();
      save.click();
    }
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    // Capture the shortcut before an input or pressable handles Enter itself.
    window.addEventListener("keydown", submitFromKeyboard, true);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("keydown", submitFromKeyboard, true);
      root.style.removeProperty("--kuwi-form-height");
      root.style.removeProperty("--kuwi-form-top");
    };
  }, [dockedForm]);
  function restorePendingScroll() {
    const target = pendingScrollRestore.current;
    if (!target || target.key !== currentScrollKey.current || scrollContentHeight.current <= target.y) return;
    scrollRef.current?.scrollTo({ y: target.y, animated: false });
    pendingScrollRestore.current = null;
  }
  function closeBackupReview() {
    setBackupCandidate(null);
    setError("");
    backTo("data-management");
  }
  function closeDataManagement() {
    setDataManagementOpen(false);
    setError("");
    backTo("settings");
  }
  /** Push a main Home or Wallet route when it differs from the current route.
   * @param view - Destination main workspace.
   */
  function navigateMain(view: "home" | "activity" | "accounts") {
    if (routeView !== view) setSavedActivity(null);
    if (routeView !== view) pushView(view);
  }
  function openTransfer(account: Account, fromWallet = false) {
    setSelectedAccount(account);
    setTransferOpen(true);
    pushView("transfer", account.id, fromWallet ? "wallet" : undefined);
  }
  const eligibleTransferSources = saved?.accounts.filter((source) =>
    source.type !== "assets" && saved.accounts.some((destination) => destination.id !== source.id && destination.type === "debit"),
  ) ?? [];
  /** Open history for a saved account, returning to Wallet if its ID is stale.
   * @param accountId - Account ID from a Home activity row.
   * @param transactionId - Activity row to focus in history.
   */
  function openHistory(accountId: string, transactionId?: string) {
    const account = saved?.accounts.find((item) => item.id === accountId);
    if (!account) {
      setError("That account is no longer available. Choose another account.");
      replaceView("accounts");
      return;
    }
    setSavedActivity(null);
    void openAccountWorkspace(account, "history", transactionId);
  }
  async function openPlannedLog(accountId: string, transactionId: string) {
    const account = saved?.accounts.find((item) => item.id === accountId);
    if (!account) return;
    setError("");
    setSavedActivity(null);
    setQuickEntry(false);
    setSelectedAccount(account);
    setHistoryReturnRoute({ view: "activity" });
    try {
      const ledger = await database<TransactionLedger>("ledger", { accountId: account.id });
      const transaction = ledger.transactions.find((item) => item.id === transactionId);
      if (!transaction?.planned) {
        setError("This entry is no longer planned. Refresh Activity and try again.");
        return;
      }
      setTransactionLedger(ledger);
      setTransactionMode("history");
      pushView("history", account.id, "activity-log", `${transaction.kind}:${transaction.id}`);
    } catch (failure) {
      setError(userFacingFailure(failure, "open"));
    }
  }
  async function openQuickEntry() {
    const account = routeView === "account" && selectedAccount
      ? selectedAccount
      : saved?.accounts[0];
    if (!account) {
      navigateMain("accounts");
      return;
    }
    quickEntryReturnView.current = {
      view: routeView,
      ...(routeView === "account" && selectedAccount ? { accountId: selectedAccount.id } : {}),
    };
    setSavedActivity(null);
    setError("");
    try {
      const ledger = await database<TransactionLedger>("ledger", { accountId: account.id });
      setSelectedAccount(account);
      setTransactionLedger(ledger);
      setTransactionMode("expense");
      setQuickEntry(true);
      pushView("quick-entry", account.id, "expense");
    } catch (failure) {
      setError(userFacingFailure(failure, "open"));
    }
  }
  return (
    <View nativeID={dockedForm ? "quick-entry-app-frame" : undefined} style={s.appFrame}>
      <ScrollView
        ref={scrollRef}
        nativeID="main-scroll"
        accessibilityRole="main"
        style={s.scroll}
        contentContainerStyle={mainWorkspace ? [s.page, s.pageWithMainNavigation] : s.page}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          if (pendingScrollRestore.current) return;
          scrollPositions.current.set(currentScrollKey.current, event.nativeEvent.contentOffset.y);
        }}
        onContentSizeChange={(_, height) => {
          scrollContentHeight.current = height;
          restorePendingScroll();
        }}
      >
        <View style={[s.shell, screenWidth >= 768 && s.shellWide, mainWorkspace && screenWidth >= 1040 && s.shellDashboard]}>
        {error && phase !== "error" && !accountForm && !backupCandidate && !dataManagementOpen ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
        <Modal
          visible={calculator}
          transparent
          animationType={reduceMotion ? "none" : "slide"}
          onRequestClose={() => setCalculator(false)}
        >
          <View style={s.overlay}>
            <View
              nativeID="opening-balance-dialog"
              accessibilityRole="dialog"
              accessibilityLabel="Opening balance"
              accessibilityViewIsModal
              aria-modal={true}
              tabIndex={-1}
              style={s.calculator}
            >
              <Text accessibilityRole="header" style={s.title}>Opening balance</Text>
              <Text style={s.balance}>{amount}</Text>
              <ScrollView style={s.keyScroll} contentContainerStyle={s.keys} keyboardShouldPersistTaps="handled">
                {[
                  "1",
                  "2",
                  "3",
                  "4",
                  "5",
                  "6",
                  "7",
                  "8",
                  "9",
                  ".",
                  "0",
                  "⌫",
                ].map((key) => (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={key === "⌫" ? "Delete digit" : key}
                    onPress={() =>
                      setAmount((value) =>
                        key === "⌫"
                          ? value.slice(0, -1) || "0"
                          : key === "."
                            ? currency === "JPY" || value.includes(".")
                              ? value
                              : value + "."
                            : value.includes(".") &&
                                value.split(".")[1].length >= 2
                              ? value
                              : value === "0"
                                ? key
                                : value + key,
                      )
                    }
                    style={s.key}
                  >
                    <Text style={s.title}>{key}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {button("Done", () => setCalculator(false), false, "primary", "check", true)}
            </View>
          </View>
        </Modal>
        {phase === "loading" ? (
          <Text style={s.copy}>Opening your local account…</Text>
        ) : phase === "error" ? (
          <View style={s.content}>
            <Text style={s.title}>Unable to open your data</Text>
            <Text accessibilityRole="alert" style={s.copy}>{error || "Kuwi could not open your saved data."}</Text>
            {openDiagnostic ? createElement("details", { style: { color: ink } },
              createElement("summary", { style: { minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" } }, "Technical details"),
              createElement("pre", { style: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 12 } }, openDiagnostic),
            ) : null}
            {button("Retry opening", () => {
              setPhase("loading");
              setError("");
              setOpenDiagnostic("");
              void load();
            }, false, "primary", "refresh", true)}
          </View>
        ) : saved ? (
          <View style={s.content}>
            {budgetOpen && budgetState && routeView === "budgets" ? (
              <BudgetWorkspace
                initialState={budgetState}
                onStateChange={setBudgetState}
                onFormStateChange={onBudgetFormStateChange}
                onSaved={setToast}
              />
            ) : transferOpen && selectedAccount && routeView === "transfer" ? (
              <TransferWorkspace
                accounts={saved.accounts}
                initialAccount={selectedAccount}
                balancesHidden={balancesHidden}
                onBack={() => {
                  setTransferOpen(false);
                  if (transferFromAccount) backTo("account", selectedAccount.id);
                  else if (activeRoute.mode === "quick" && quickTransferReturnAccount)
                    backTo("quick-entry", quickTransferReturnAccount);
                  else backTo("accounts");
                }}
                onTransfer={(result) => {
                  setHomeDashboard(null);
                  setSaved((current) => current ? { ...current, accounts: result.accounts } : current);
                  setSelectedAccount(result.ledger.account);
                  setTransactionLedger(result.ledger);
                  setTransactionMode(null);
                  setTransferOpen(false);
                  setToast("Transfer saved.");
                  if (transferFromAccount) replaceView("account", result.ledger.account.id);
                  else if (activeRoute.mode === "quick") replaceView("accounts");
                  else backTo("accounts");
                }}
              />
            ) : transactionMode && transactionLedger && (routeView === transactionMode || routeView === "transaction-edit" || routeView === "quick-entry") ? (
              <TransactionWorkspace
                mode={transactionMode}
                ledger={transactionLedger}
                quickEntry={quickEntry}
                activeRoute={routeView}
                activeTransactionId={activeRoute.transactionId}
                confirmPlannedLog={activeRoute.mode === "activity-log"}
                editReturnLabel={directActivityEdit ? "Back to Activity" : undefined}
                onOpenTransfer={quickEntry && eligibleTransferSources.length ? (accountId) => {
                  const source = eligibleTransferSources.find(({ id }) => id === accountId) ?? eligibleTransferSources[0];
                  setQuickTransferReturnAccount(activeRoute.accountId);
                  setSelectedAccount(source);
                  setQuickEntry(false);
                  setTransferOpen(true);
                  pushView("transfer", source.id, "quick");
                } : undefined}
                onCorrectTransfer={(accountId) => {
                  const source = eligibleTransferSources.find(({ id }) => id === accountId);
                  if (!source) return;
                  setQuickTransferReturnAccount(undefined);
                  setSelectedAccount(source);
                  setTransferOpen(true);
                  pushView("transfer", source.id, "wallet");
                }}
                balancesHidden={balancesHidden}
                historyBackLabel={historyReturnRoute.view === "activity"
                  ? "Back to all activity"
                  : historyReturnRoute.view === "home" ? "Back to Home" : "Back to account"}
                onNavigate={(view, accountId, transactionId) => {
                  if (directActivityEdit && view === "history") {
                    backTo("activity");
                    return;
                  }
                  pushView(view, accountId, undefined, transactionId);
                }}
                onAccountChange={(accountId) => {
                  const nextAccount = saved.accounts.find((item) => item.id === accountId);
                  if (nextAccount) setSelectedAccount(nextAccount);
                  if (routeView === "quick-entry") replaceView("quick-entry", accountId, activeRoute.mode === "income" ? "income" : "expense");
                  void database<TransactionLedger>("ledger", { accountId })
                    .then(setTransactionLedger)
                    .catch((failure: Error) => setError(userFacingFailure(failure, "open")));
                }}
                onModeChange={(mode, accountId) => replaceView("quick-entry", accountId, mode)}
                onBack={() => {
                  setTransactionMode(null);
                  if (quickEntry) {
                    setQuickEntry(false);
                    backTo(quickEntryReturnView.current.view, quickEntryReturnView.current.accountId);
                  } else if (transactionMode === "history") {
                    const destination = historyReturnRoute;
                    backTo(
                      destination.view,
                      destination.view === "account"
                        ? destination.accountId ?? selectedAccount?.id
                        : destination.accountId,
                    );
                  }
                  else backTo("account", selectedAccount?.id);
                }}
                onLedgerChange={(next) => {
                  setHomeDashboard(null);
                  setTransactionLedger(next);
                  setSelectedAccount(next.account);
                  setSaved((current) => current ? {
                    ...current,
                    accounts: next.accounts,
                  } : current);
                }}
                onSaved={announceSaved}
              />
            ) : backupCandidate && routeView === "backup-review" ? (
              <View style={s.form}>
                <FormHeader title="Review backup" dirty={false} onClose={closeBackupReview} disabled={saving} />
                {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
                <Text style={s.label}>{backupCandidate.name}</Text>
                <Text style={s.note}>Exported {new Date(backupCandidate.details.exportedAt).toLocaleString()}</Text>
                <Text accessibilityRole="header" aria-level={2} style={s.label}>Records to replace</Text>
                {([
                  ["Accounts", "accounts"],
                  ["Expenses", "expenses"],
                  ["Income", "incomes"],
                  ["Transfers", "transfers"],
                  ["Budgets", "budgets"],
                ] as const).map(([label, key]) => (
                  <Text key={key} style={s.note}>
                    {label}: {backupCandidate.details.currentLedger[key]} current → {backupCandidate.details.backupLedger[key]} in backup
                  </Text>
                ))}
                <Text style={s.warning}>Replacing local data will replace the accounts, activity, transfers, and budgets saved in this browser.</Text>
                {button(saving ? "Exporting…" : "Export current backup", () => void exportBackup(), saving, "secondary", "download")}
                {button("Replace local data", () => setRestoreConfirming(true), saving, "primary", "upload")}
                <ActionConfirmation
                  visible={restoreConfirming}
                  title="Replace local data?"
                  message="Your saved accounts, activity, transfers, and budgets will be replaced by this backup."
                  cancelLabel="Cancel"
                  confirmLabel="Replace local data"
                  onCancel={() => setRestoreConfirming(false)}
                  onConfirm={() => { setRestoreConfirming(false); void confirmBackupRestore(); }}
                  disabled={saving}
                />
              </View>
            ) : dataManagementOpen ? (
              <View style={s.dataManagement}>
                <View style={s.recoveryHeader}>
                  <BackButton label="Back to Settings" onPress={closeDataManagement} />
                  <Text accessibilityRole="header" nativeID="route-heading" style={s.sectionTitle}>Data &amp; recovery</Text>
                </View>
                {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
                <Text style={s.note}>Safari and the Home Screen app keep separate ledgers.</Text>
                <Text style={s.note}>1. Export a backup from this container.</Text>
                <Text style={s.note}>2. Open Kuwi in the other container.</Text>
                <Text style={s.note}>3. Restore the backup there and compare its record counts before replacing local data.</Text>
                {button(saving ? "Exporting…" : "Export backup", () => void exportBackup(), saving, "primary", "download")}
                {button(saving ? "Checking…" : "Restore backup", chooseBackupFile, saving, "secondary", "upload")}
              </View>
            ) : routeView === "settings" ? (
              <SettingsWorkspace
                onBack={() => backTo("home")}
                onOpenRecovery={() => { setDataManagementOpen(true); pushView("data-management"); }}
              />
            ) : accountForm && ["new-account", "edit-account"].includes(routeView) ? (
              <View style={s.form}>
                <FormHeader
                  title={accountForm.mode === "create" ? "New account" : "Edit account"}
                  dirty={accountFormDirty}
                  onClose={closeAccountForm}
                  disabled={saving}
                />
                <Text style={s.label}>Account name</Text>
                <TextInput
                  accessibilityLabel="Account name"
                  accessibilityHint={accountFieldError?.field === "name" ? accountFieldError.message : undefined}
                  value={accountName}
                  onChangeText={(value) => { setAccountName(value); if (accountFieldError?.field === "name") setAccountFieldError(null); }}
                  style={s.input}
                />
                {accountFieldError?.field === "name" ? <Text accessibilityRole="alert" style={s.error}>{accountFieldError.message}</Text> : null}
                {accountForm.mode === "create" ? (
                  <>
                    <Text style={s.label}>Account type</Text>
                    <View accessibilityRole="radiogroup" accessibilityLabel="Account type" style={s.typeOptions}>
                      {(["debit", "assets", "credit"] as const).map((type) => (
                        <Pressable
                          key={type}
                          accessibilityRole="radio"
                          aria-checked={accountType === type}
                          tabIndex={accountType === type ? 0 : -1}
                          accessibilityState={{ checked: accountType === type }}
                          accessibilityLabel={type === "assets" ? "Assets" : type === "credit" ? "Credit" : "Debit"}
                          onPress={() => {
                            setAccountFieldError(null);
                            setAccountType(type);
                            setAccountBalance("0");
                            setCreditOwedEnabled(false);
                          }}
                          style={[s.typeOption, accountType === type && s.typeSelected]}
                        >
                          <Text style={s.label}>{type === "assets" ? "Assets" : type === "credit" ? "Credit" : "Debit"}{accountType === type ? "  ✓" : ""}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={s.note}>
                      {accountType === "debit"
                        ? "Debit wallets hold money you can spend or move. They can receive income and transfers."
                        : accountType === "assets"
                          ? "Assets track value such as investments. You can record expenses against them, but they cannot receive income or be used in transfers."
                          : "Credit wallets track what you owe. Income lowers the amount owed, and transfers sent from this wallet add to it up to the credit limit."}
                    </Text>
                  </>
                ) : null}
                <Text style={s.label}>Currency</Text>
                <View accessibilityRole="group" accessibilityLabel="Currency" style={s.currencyOptions}>
                  {currencies.map(([code, label]) => (
                    <Pressable
                      key={code}
                      accessibilityRole="button"
                      aria-pressed={accountCurrency === code}
                      accessibilityLabel={`${code} ${label}`}
                      accessibilityState={{ selected: accountCurrency === code }}
                      disabled={accountForm.mode === "edit" && Boolean(accountForm.account.has_activity)}
                      onPress={() => {
                        setAccountFieldError(null);
                        setAccountCurrency(code);
                        setAccountBalance((value) => cleanAmountInput(value, code));
                        setCreditLimit((value) => cleanAmountInput(value, code));
                      }}
                      style={[
                        s.currencyOption,
                        accountCurrency === code && s.typeSelected,
                        accountForm.mode === "edit" && accountForm.account.has_activity ? s.disabled : null,
                      ]}
                    >
                      <Text style={s.label}>{code}{accountCurrency === code ? "  ✓" : ""}</Text>
                    </Pressable>
                  ))}
                </View>
                {accountType === "credit" ? (
                  <>
                    <Text style={s.label}>Credit limit ({accountCurrency})</Text>
                    <TextInput
                      accessibilityLabel={`Credit limit (${accountCurrency})`}
                      accessibilityHint={accountFieldError?.field === "limit" ? accountFieldError.message : undefined}
                      value={creditLimit}
                      onChangeText={(value) => { setCreditLimit(cleanAmountInput(value, accountCurrency)); if (accountFieldError?.field === "limit") setAccountFieldError(null); }}
                      keyboardType="decimal-pad"
                      style={s.input}
                    />
                    {accountFieldError?.field === "limit" ? <Text accessibilityRole="alert" style={s.error}>{accountFieldError.message}</Text> : null}
                    {accountForm.mode === "create" ? (
                      <>
                        {button(creditOwedEnabled ? "Remove current balance" : "Add current balance", () => {
                          setCreditOwedEnabled(!creditOwedEnabled);
                          if (!creditOwedEnabled) setAccountBalance("0");
                        })}
                        {creditOwedEnabled ? (
                          <>
                            <Text style={s.label}>Current balance ({accountCurrency})</Text>
                            <TextInput
                              accessibilityLabel={`Current balance (${accountCurrency})`}
                              accessibilityHint={accountFieldError?.field === "balance" ? accountFieldError.message : undefined}
                              value={accountBalance}
                              selectTextOnFocus
                              onChangeText={(value) => { setAccountBalance(cleanAmountInput(value, accountCurrency)); if (accountFieldError?.field === "balance") setAccountFieldError(null); }}
                              keyboardType="decimal-pad"
                              style={s.input}
                            />
                            {accountFieldError?.field === "balance" ? <Text accessibilityRole="alert" style={s.error}>{accountFieldError.message}</Text> : null}
                          </>
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={s.label}>Opening balance ({accountCurrency})</Text>
                    <TextInput
                      accessibilityLabel={`Opening balance (${accountCurrency})`}
                      accessibilityHint={accountFieldError?.field === "balance" ? accountFieldError.message : undefined}
                      value={accountBalance}
                      selectTextOnFocus
                      onChangeText={(value) => { setAccountBalance(cleanAmountInput(value, accountCurrency)); if (accountFieldError?.field === "balance") setAccountFieldError(null); }}
                      keyboardType="decimal-pad"
                      editable={accountForm.mode === "create" || !accountForm.account.has_activity}
                      style={[s.input, accountForm.mode === "edit" && Boolean(accountForm.account.has_activity) && s.lockedInput]}
                    />
                    {accountFieldError?.field === "balance" ? <Text accessibilityRole="alert" style={s.error}>{accountFieldError.message}</Text> : null}
                  </>
                )}
                {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
                {button(
                  saving ? "Saving…" : accountForm.mode === "create" ? "Save account" : "Save changes",
                  () => void saveAccount(),
                  saving,
                  "primary",
                  "check",
                )}
              </View>
            ) : dockedForm ? (
              <Text accessibilityRole="status" style={s.copy}>Opening the form…</Text>
            ) : routeView === "home" ? homeDashboard ? (
              <HomeWorkspace
                dashboard={homeDashboard}
                onOpenHistory={openHistory}
                savedActivity={savedActivity}
                onAddTransaction={() => void openQuickEntry()}
                onOpenWallet={() => navigateMain("accounts")}
                balancesHidden={balancesHidden}
                onOpenAllActivity={() => pushView("activity")}
                onOpenSettings={() => pushView("settings")}
              />
            ) : <Text style={s.copy}>Loading your activity…</Text>
            : routeView === "activity" ? homeDashboard ? (
              <AllActivityWorkspace
                dashboard={homeDashboard}
                onOpenHistory={openHistory}
                onEdit={(accountId, transactionId) => {
                  setSavedActivity(null);
                  setTransactionLedger(null);
                  pushView("transaction-edit", accountId, "activity", transactionId);
                }}
                onLog={(accountId, transactionId) => void openPlannedLog(accountId, transactionId)}
              />
            ) : <Text accessibilityRole="status" style={s.copy}>Loading your activity…</Text>
            : routeView === "account" && selectedAccount ? (
              <View style={s.accountDetails}>
                <Text accessibilityRole="header" nativeID="route-heading" style={s.sectionTitle}>
                  {selectedAccount.name}
                </Text>
                <BackButton label="Back to Wallet" onPress={() => { setSelectedAccount(null); backTo("accounts"); }} />
                <Text style={s.note}>
                  {selectedAccount.type === "assets" ? "Assets" : selectedAccount.type === "credit" ? "Credit" : "Debit"} account
                </Text>
                {selectedAccount.type === "assets" ? (
                  <Text style={s.note}>Assets wallets cannot receive income. Choose a Debit or Credit wallet when logging income.</Text>
                ) : null}
                <Text style={s.label}>Balance</Text>
                <Text accessibilityLabel={balancesHidden ? "Balance hidden" : undefined} style={s.accountBalance}>
                  {balancesHidden ? "••••••" : formatMoney(selectedAccount.balance_minor, selectedAccount.currency_code)}
                </Text>
                <Text style={s.note}>Currency {selectedAccount.currency_code}</Text>
                {selectedAccount.type === "credit" && selectedAccount.credit_limit_minor !== null ? (
                  <Text style={s.note}>
                    Credit limit {balancesHidden ? "••••••" : formatMoney(selectedAccount.credit_limit_minor, selectedAccount.currency_code)}
                  </Text>
                ) : null}
                {button("Add expense", () => void openTransactionWorkspace("expense"), false, "primary", "expense")}
                {selectedAccount.type !== "assets"
                  ? button("Add income", () => void openTransactionWorkspace("income"), false, "secondary", "income")
                  : null}
                {selectedAccount.type !== "assets"
                  ? button("Transfer between accounts", () => openTransfer(selectedAccount), false, "secondary", "transfer")
                  : null}
                {button("Transaction history", () => void openTransactionWorkspace("history"), false, "secondary", "history")}
                {button("Edit account details", () => editAccount(selectedAccount), false, "secondary", "edit", true)}
              </View>
            ) : (
              <>
                <WalletWorkspace
                  accounts={saved.accounts}
                  formatMoney={formatMoney}
                  onOpenAccount={(account) => {
                    setSelectedAccount(account);
                    pushView("account", account.id);
                  }}
                  onEditAccount={(account) => editAccount(account)}
                  onAddAccount={() => editAccount()}
                  onTransfer={openTransfer}
                  hidden={balancesHidden}
                  onToggleVisibility={() => {
                    const next = !balancesHidden;
                    if (!saveWalletBalancesHidden(next)) return false;
                    setBalancesHidden(next);
                    return true;
                  }}
                />
              </>
            )}
          </View>
        ) : (
          <View style={s.content}>
            <Animated.View
              key={`${step}-${intro}`}
              entering={FadeIn.duration(300).reduceMotion(ReduceMotion.System)}
            >
              <View nativeID={step === 0 ? "welcome-mark" : undefined} style={s.welcomeMark}>
                <KoalaMascot pose="welcome" size={118} />
              </View>
            </Animated.View>
            {step === 0 ? (
              <>
                <Text accessibilityRole="header" aria-level={1} style={s.title}>Make yourself at home.</Text>
                <Text style={s.copy}>
                  Start with your name and the money you have today.
                </Text>
                {button("Continue offline", () => setStep(1), false, "primary", "next")}
                <Text style={s.note}>
                  Safari and the Home Screen app keep separate data. Use Settings → Data &amp; recovery to move a backup between them.
                </Text>
              </>
            ) : step === 1 ? (
              <>
                <Text accessibilityRole="header" aria-level={1} style={s.title}>What should Kuwi call you?</Text>
                <Text style={s.label}>Preferred name</Text>
                <TextInput
                  accessibilityLabel="Preferred name"
                  value={name}
                  onChangeText={setName}
                  autoComplete="given-name"
                  maxLength={100}
                  style={s.input}
                  returnKeyType="next"
                  onSubmitEditing={() => {
                    if (name.trim()) setStep(4);
                  }}
                />
                {button("Next", () => setStep(4), !name.trim(), "primary", "next")}
              </>
            ) : step === 4 ? (
              <>
                <BackButton label="Back" onPress={() => intro > 0 ? setIntro(intro - 1) : setStep(1)} />
                <Text accessibilityRole="header" aria-level={1} style={s.title}>
                  {
                    [
                      "A little more clarity.",
                      "A place for every peso.",
                      "Room for your plans.",
                    ][intro]
                  }
                </Text>
                <Text style={s.copy}>
                  {
                    [
                      "See where your money goes, one day at a time.",
                      "Start with the cash or account you use most.",
                      "Build from what you have today.",
                    ][intro]
                  }
                </Text>
                {button("Next", () => {
                  if (intro < 2) setIntro(intro + 1);
                  else setStep(2);
                }, false, "primary", "next")}
                {button("Skip introduction", () => setStep(2))}
              </>
            ) : step === 2 ? (
              <>
                <BackButton label="Back to your name" onPress={() => setStep(1)} />
                <Text accessibilityRole="header" aria-level={1} style={s.title}>Your main currency</Text>
                <Text style={s.copy}>
                  {currencies.find((item) => item[0] === currency)?.[1]} (
                  {currency})
                </Text>
                <View accessibilityRole="group" accessibilityLabel="Main currency" style={s.currencyChoices}>
                {currencies.map(([code, label]) => (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    aria-pressed={currency === code}
                    accessibilityLabel={`${code} ${label}`}
                    accessibilityState={{ selected: currency === code }}
                    onPress={() => setCurrency(code)}
                    style={[
                      s.input,
                      currency === code && {
                        borderColor: accentButton,
                        borderWidth: 2,
                      },
                    ]}
                  >
                    <Text style={s.label}>
                      <Text style={{ fontWeight: "700" }}>{code}</Text>{" "}
                      <Text style={{ fontWeight: "400" }}>{label}</Text>
                    </Text>
                  </Pressable>
                ))}
                </View>
                {button("Next", () => setStep(3), false, "primary", "next")}
              </>
            ) : (
              <>
                <BackButton label="Back to currency" onPress={() => setStep(2)} disabled={saving} />
                <Text accessibilityRole="header" aria-level={1} style={s.title}>Your first account</Text>
                <Text style={s.label}>Account name</Text>
                <TextInput
                  accessibilityLabel="Account name"
                  value={account}
                  onChangeText={setAccount}
                  style={s.input}
                />
                <Text style={s.label}>Opening balance ({currency})</Text>
                <TextInput
                  accessibilityLabel={`Opening balance (${currency})`}
                  value={amount}
                  onChangeText={setAmount}
                  selectTextOnFocus
                  keyboardType="decimal-pad"
                  style={s.input}
                />
                {button("Use number pad", () => setCalculator(true), false, "primary", "keypad")}
                <Text style={s.note}>Leave the name blank to use Cash.</Text>
                {button(
                  saving ? "Saving…" : "Save my account",
                  () => void finish(),
                  saving,
                  "primary",
                  "check",
                )}
              </>
            )}
          </View>
        )}
        </View>
      </ScrollView>
      {saved && mainWorkspace && phase === "ready" && !["new-account", "edit-account"].includes(routeView) && !transactionMode && !transferOpen && !dockedForm ? (
        <View accessibilityRole="navigation" accessibilityLabel="Main navigation" style={[s.bottomNav, ["home", "activity"].includes(routeView) && s.bottomNavHome]}>
          {routeView === "accounts" || routeView === "account" ? <KoalaPeek pose="wallet-peek" testID="wallet-koala-peek" /> : null}
          {budgetsSelected ? <KoalaPeek pose="budget-peek" testID="budgets-koala-peek" /> : null}
          <View nativeID="main-navigation-pill" style={s.navPill}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: routeView === "home" }} aria-current={routeView === "home" ? "page" : undefined} onPress={() => navigateMain("home")} style={[s.navItem, routeView === "home" && s.navItemSelected]}>
              <NavigationIcon name="home" selected={routeView === "home"} />
              <Text style={[s.navLabel, routeView === "home" && s.navLabelSelected]}>Home</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: routeView === "activity" }} aria-current={routeView === "activity" ? "page" : undefined} onPress={() => navigateMain("activity")} style={[s.navItem, routeView === "activity" && s.navItemSelected]}>
              <NavigationIcon name="activity" selected={routeView === "activity"} />
              <Text style={[s.navLabel, routeView === "activity" && s.navLabelSelected]}>Activity</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: routeView === "accounts" || routeView === "account" }} aria-current={routeView === "accounts" || routeView === "account" ? "page" : undefined} onPress={() => navigateMain("accounts")} style={[s.navItem, (routeView === "accounts" || routeView === "account") && s.navItemSelected]}>
              <NavigationIcon name="wallet" selected={routeView === "accounts" || routeView === "account"} />
              <Text style={[s.navLabel, (routeView === "accounts" || routeView === "account") && s.navLabelSelected]}>Wallet</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: budgetsSelected }}
              aria-current={budgetsSelected ? "page" : undefined}
              onPress={() => { if (!budgetsSelected) void openBudgetWorkspace(); }}
              style={[s.navItem, budgetsSelected && s.navItemSelected]}
            >
              <NavigationIcon name="budgets" selected={budgetsSelected} />
              <Text style={[s.navLabel, budgetsSelected && s.navLabelSelected]}>Budgets</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Add transaction" onPress={() => void openQuickEntry()} style={[s.addNavItem]}>
            <NavigationIcon name="add" selected />
          </Pressable>
        </View>
      ) : null}
      <SuccessToast message={toast} />
    </View>
  );
}
const s = StyleSheet.create({
  appFrame: { flex: 1, minHeight: "100%", backgroundColor: pageBackground },
  scroll: { flex: 1 },
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "color-mix(in srgb, var(--kuwi-ink) 40%, transparent)",
  },
  calculator: {
    width: "100%",
    maxHeight: "100%",
    flexShrink: 1,
    overflow: "hidden",
    backgroundColor: pageBackground,
    padding: 16,
    paddingBottom: "max(12px, env(safe-area-inset-bottom))",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: 8,
  },
  keyScroll: { flexShrink: 1, minHeight: 0 },
  keys: { flexDirection: "row", flexWrap: "wrap" },
  key: { width: "33.33%", minHeight: 44, paddingHorizontal: 8, paddingVertical: 6, alignItems: "center", justifyContent: "center" },
  page: { flexGrow: 1, backgroundColor: pageBackground, paddingHorizontal: 24, paddingTop: "max(24px, env(safe-area-inset-top))", paddingBottom: 24, paddingLeft: "max(20px, env(safe-area-inset-left))", paddingRight: "max(20px, env(safe-area-inset-right))" },
  pageWithMainNavigation: { paddingBottom: 128 },
  shell: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    paddingTop: 24,
    paddingBottom: 32,
  },
  shellWide: { maxWidth: 760 },
  shellDashboard: { maxWidth: 1100 },
  content: { gap: 18 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: "700", color: ink },
  copy: { fontSize: 17, lineHeight: 26, color: ink },
  label: { fontSize: 16, fontWeight: "600", color: ink },
  note: { fontSize: 14, lineHeight: 22, color: "var(--kuwi-secondary-text)" },
  welcomeMark: {
    width: 104,
    height: 104,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 52,
    borderWidth: 2,
    borderColor: "var(--kuwi-accent-on)",
    backgroundColor: "var(--kuwi-accent-button)",
    marginBottom: 12,
    overflow: "visible",
    shadowColor: "var(--kuwi-ink)",
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  input: {
    padding: 18,
    borderWidth: 1,
    borderColor: "var(--kuwi-input-border)",
    borderRadius: 14,
    fontSize: 18,
    color: ink,
    backgroundColor: "var(--kuwi-surface)",
  },
  button: {
    padding: 18,
    borderRadius: 14,
    backgroundColor: accentButton,
    alignItems: "center",
  },
  iconOnlyButton: { width: 44, height: 44, justifyContent: "center", padding: 0 },
  buttonText: { color: "var(--kuwi-accent-on)", fontSize: 17, fontWeight: "600" },
  secondaryButton: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: accentButton, backgroundColor: "var(--kuwi-surface)", alignItems: "center" },
  secondaryButtonText: { color: ink, fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  error: {
    backgroundColor: "var(--kuwi-error-bg)",
    color: "var(--kuwi-error-fg)",
    padding: 16,
    marginBottom: 20,
    borderRadius: 12,
  },
  warning: { color: "var(--kuwi-warning-fg)", padding: 14, borderRadius: 12, backgroundColor: "var(--kuwi-warning-bg)", lineHeight: 22 },
  success: { color: "var(--kuwi-success-fg)", padding: 12, borderRadius: 10, backgroundColor: "var(--kuwi-selected)" },
  account: {
    backgroundColor: "var(--kuwi-selected)",
    padding: 18,
    borderRadius: 14,
    gap: 12,
  },
  accounts: { gap: 16 },
  dataManagement: { gap: 14 },
  form: { gap: 14 },
  recoveryHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  accountDetails: { gap: 12 },
  sectionTitle: { fontSize: 24, lineHeight: 30, fontWeight: "700", color: ink },
  accountHeading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  accountCopy: { flex: 1, gap: 5 },
  accountBalance: { maxWidth: "100%", flexShrink: 1, fontSize: 19, fontWeight: "700", color: ink, fontVariant: ["tabular-nums"] },
  editButton: { alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: "var(--kuwi-page)" },
  editButtonText: { color: accentText, fontSize: 14, fontWeight: "700" },
  typeOptions: { flexDirection: "row", gap: 8 },
  typeOption: { flex: 1, alignItems: "center", minHeight: 44, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: "var(--kuwi-input-border)", backgroundColor: "var(--kuwi-surface)" },
  typeSelected: { borderColor: accentButton, borderWidth: 2, backgroundColor: "var(--kuwi-selected)" },
  currencyOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  currencyChoices: { gap: 8 },
  currencyOption: { minWidth: 54, minHeight: 44, alignItems: "center", justifyContent: "center", paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: "var(--kuwi-input-border)", backgroundColor: "var(--kuwi-surface)" },
  lockedInput: { opacity: 0.65, backgroundColor: "var(--kuwi-selected)" },
  balance: { fontSize: 36, fontWeight: "600", color: ink },
  bottomNav: { width: "100%", flexShrink: 0, flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: 9, paddingTop: 50, paddingBottom: "max(12px, env(safe-area-inset-bottom))", paddingLeft: "max(12px, env(safe-area-inset-left))", paddingRight: "max(12px, env(safe-area-inset-right))" },
  bottomNavHome: { paddingTop: 12 },
  navPill: { flex: 1, minWidth: 0, maxWidth: 360, flexDirection: "row", alignItems: "center", gap: 2, padding: 5, borderRadius: 999, borderWidth: 1, borderColor: "var(--kuwi-border)", backgroundColor: "color-mix(in srgb, var(--kuwi-surface) 82%, transparent)", shadowColor: "#000000", shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  navItem: { flex: 1, minWidth: 0, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 1, borderRadius: 999 },
  navItemSelected: { backgroundColor: "var(--kuwi-selected)" },
  navLabel: { color: "var(--kuwi-secondary-text)", fontSize: 11, lineHeight: 15, fontWeight: "600" },
  navLabelSelected: { color: ink, fontWeight: "700" },
  addNavItem: { flex: 0, width: 54, height: 54, minWidth: 54, alignItems: "center", justifyContent: "center", padding: 0, borderRadius: 27, backgroundColor: accentButton, shadowColor: "#000000", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 9 },
});

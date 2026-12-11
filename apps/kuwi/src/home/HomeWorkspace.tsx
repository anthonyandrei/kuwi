import { ActionIcon, ActionLabel } from "../ui/ScreenControls";
import { createElement, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { DashboardTransaction, DashboardTransfer, HomeDashboard } from "../storage/client";
import { dateLabel, homePeriod, localCalendarDate, shortDateRange, type HomePeriod } from "./periods";
import { KoalaMascot } from "./KoalaMascot";

const ink = "var(--kuwi-ink)";
const card = "var(--kuwi-surface)";
const palette = ["var(--kuwi-chart-1)", "var(--kuwi-chart-2)", "var(--kuwi-chart-3)", "var(--kuwi-chart-4)", "var(--kuwi-chart-5)", "var(--kuwi-chart-6)"];
const periodOptions: { key: HomePeriod; label: string }[] = [
  { key: "daily", label: "Day" },
  { key: "weekly", label: "Week" },
  { key: "monthly", label: "Month" },
];

/** Format stored minor units using the account currency's fractional precision.
 * @param amountMinor - Integer amount in minor currency units.
 * @param currency - ISO 4217 currency code.
 * @param decimalPlaces - Number of fractional digits for the currency.
 * @returns A localized currency amount.
 */
function formattedMoney(amountMinor: number, currency: string, decimalPlaces: number) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(amountMinor / 10 ** decimalPlaces);
}

/** Build an SVG wedge path for an angular slice of the category chart.
 * @param startDegrees - Slice start angle measured clockwise from the x-axis.
 * @param endDegrees - Slice end angle, greater than the start angle.
 * @param radius - Wedge radius in the chart's 144-unit view box.
 * @returns An SVG path centered at (72, 72).
 */
function pieSlicePath(startDegrees: number, endDegrees: number, radius: number) {
  const point = (degrees: number) => {
    const radians = degrees * Math.PI / 180;
    return { x: 72 + radius * Math.cos(radians), y: 72 + radius * Math.sin(radians) };
  };
  const start = point(startDegrees);
  const end = point(endDegrees);
  const largeArc = endDegrees - startDegrees > 180 ? 1 : 0;
  return `M 72 72 L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

/** Draw the category breakdown; the adjacent text list carries the exact values.
 * @param categories - Nonnegative minor-unit totals in display order.
 * @returns A ring for an empty period or a labeled category pie chart.
 */
function SpendingChart({ categories }: { categories: { key: string; label: string; amount: number }[] }) {
  const total = categories.reduce((sum, category) => sum + category.amount, 0);
  if (total <= 0) {
    return (
      <Svg width={144} height={144} viewBox="0 0 144 144" accessibilityRole="image" accessibilityLabel="No spending recorded in this period">
        <Circle cx="72" cy="72" r="56" fill="none" stroke="var(--kuwi-divider)" strokeWidth="22" />
      </Svg>
    );
  }
  const slices = categories.reduce<{ angle: number; paths: { key: string; path: string; color: string }[] }>((current, category, index) => {
    const end = current.angle + category.amount / total * 360;
    const path = category.amount === total
      ? "M 72 15 A 57 57 0 1 1 71.99 15 Z"
      : pieSlicePath(current.angle, end, 57);
    return {
      angle: end,
      paths: [...current.paths, { key: category.key, path, color: palette[index % palette.length] }],
    };
  }, { angle: -90, paths: [] }).paths;
  return (
    <Svg width={144} height={144} viewBox="0 0 144 144" accessibilityRole="image" accessibilityLabel="Spending by category, with amounts listed below">
      {slices.map((slice) => <Path key={slice.key} d={slice.path} fill={slice.color} />)}
      <Circle cx="72" cy="72" r="35" fill={card} />
      <Circle cx="72" cy="72" r="57" fill="none" stroke={card} strokeWidth="2" />
    </Svg>
  );
}

function SpendingEmptyIcon() {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" accessible={false}>
      <Path d="M5 4.75h14A1.25 1.25 0 0 1 20.25 6v14l-3.75-2-4.5 2-4.5-2-3.75 2V6A1.25 1.25 0 0 1 5 4.75Z" fill="none" stroke="var(--kuwi-accent-text)" strokeWidth={1.7} strokeLinejoin="round" />
      <Path d="M8 9h8M8 12.5h5" fill="none" stroke="var(--kuwi-accent-text)" strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}

type TimelineItem = {
  id: string;
  date: string;
  createdAt: string;
  kind: "expense" | "income" | "transfer";
  accountId: string;
  title: string;
  subtitle: string;
  amount: string;
  planned: boolean;
  relatedAccountId?: string;
  editId?: string;
};
const activityPageSize = 50;

/** Merge finance rows into the most recent twelve dated activity entries.
 * @param transactions - Posted and planned income or expense records.
 * @param transfers - Saved account-to-account transfers.
 * @returns Display rows sorted newest first, with each row's own currency.
 */
function timelineItems(
  transactions: DashboardTransaction[],
  transfers: DashboardTransfer[],
  focusedId?: string,
  limit = 12,
): TimelineItem[] {
  const transactionItems = transactions.map((item): TimelineItem => ({
    id: `${item.kind}:${item.id}`,
    date: item.date,
    createdAt: item.created_at,
    kind: item.kind,
    accountId: item.account_id,
    title: item.note || item.category_label || (item.kind === "income" ? "Income" : "Expense"),
    subtitle: `${item.account_name} · ${item.category_label ?? (item.kind === "income" ? "Income" : "Expense")}`,
    amount: `${item.kind === "income" ? "+" : "−"}${formattedMoney(item.planned ? item.planned_amount_minor ?? item.amount_minor : item.amount_minor, item.currency_code, item.decimal_places)} ${item.currency_code}`,
    planned: Boolean(item.planned),
    editId: item.transfer_id ? undefined : item.id,
  }));
  const transferItems = transfers.map((item): TimelineItem => ({
    id: `transfer:${item.id}`,
    date: item.date,
    createdAt: item.created_at,
    kind: "transfer",
    accountId: item.from_account_id,
    relatedAccountId: item.to_account_id,
    title: item.note || "Transfer",
    subtitle: `Sent from ${item.from_account_name} to ${item.to_account_name}${item.fee_amount_minor > 0 ? ` · Fee out: −${formattedMoney(item.fee_amount_minor, item.from_currency_code, item.from_decimal_places)} ${item.from_currency_code}` : ""}`,
    amount: `Out: −${formattedMoney(item.amount_minor, item.from_currency_code, item.from_decimal_places)} ${item.from_currency_code} · In: +${formattedMoney(item.received_amount_minor, item.to_currency_code, item.to_decimal_places)} ${item.to_currency_code}`,
    planned: false,
  }));
  const sorted = [...transactionItems, ...transferItems]
    .sort((left, right) => right.date.localeCompare(left.date) || right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));
  const recent = sorted.slice(0, limit);
  const focusedItem = focusedId ? sorted.find((item) => item.id === focusedId) : undefined;
  if (focusedItem && !recent.some((item) => item.id === focusedItem.id)) recent.push(focusedItem);
  return recent.sort((left, right) => right.date.localeCompare(left.date) || right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));
}

/** Show balances and recent activity before period spending analysis.
 * @param dashboard - Canonical profile, accounts, categories, and finance records.
 * @param onOpenHistory - Opens history focused on the selected activity row.
 * @param savedActivity - A newly saved row to announce and bring into view.
 * @param onAddTransaction - Opens the existing transaction choices.
 * @param onOpenWallet - Opens Wallet for account setup.
 */
export function HomeWorkspace({
  dashboard,
  onOpenHistory,
  savedActivity,
  onAddTransaction,
  onOpenWallet,
  balancesHidden = false,
  onOpenAllActivity,
  onOpenSettings,
}: {
  dashboard: HomeDashboard;
  onOpenHistory: (accountId: string, transactionId?: string) => void;
  savedActivity: { id: string; message: string } | null;
  onAddTransaction: () => void;
  onOpenWallet: () => void;
  balancesHidden?: boolean;
  onOpenAllActivity: () => void;
  onOpenSettings: () => void;
}) {
  const width = useWindowDimensions().width;
  const compact = width < 360;
  const [period, setPeriod] = useState<HomePeriod>("weekly");
  const [pinnedActivityId, setPinnedActivityId] = useState<string | null>(null);
  const [currency, setCurrency] = useState(() => {
    const available = new Set(dashboard.accounts.map((account) => account.currency_code));
    return available.has(dashboard.preferred_currency)
      ? dashboard.preferred_currency
      : dashboard.accounts[0]?.currency_code ?? dashboard.preferred_currency;
  });
  const availableCurrencies = [...new Set(dashboard.accounts.map((account) => account.currency_code))];
  const netWorthByCurrency = new Map<string, { have: number; owe: number }>();
  for (const account of dashboard.accounts) {
    const total = netWorthByCurrency.get(account.currency_code) ?? { have: 0, owe: 0 };
    if (account.type === "credit") total.owe += account.balance_minor;
    else total.have += account.balance_minor;
    netWorthByCurrency.set(account.currency_code, total);
  }
  const selectedAccount = dashboard.accounts.find((account) => account.currency_code === currency) ?? dashboard.accounts[0];
  const decimalPlaces = selectedAccount?.decimal_places ?? (currency === "JPY" ? 0 : 2);
  const range = homePeriod(period, localCalendarDate(), dashboard.monthly_cycle_start_day);
  const categoryTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of dashboard.transactions) {
      if (item.kind !== "expense" || item.currency_code !== currency || item.date < range.start || item.date > range.end || item.planned) continue;
      const label = item.category_label ?? "Other";
      totals.set(label, (totals.get(label) ?? 0) + item.amount_minor);
    }
    return [...totals].map(([label, amount]) => ({ label, amount })).sort((left, right) => right.amount - left.amount || left.label.localeCompare(right.label));
  }, [dashboard.transactions, currency, range.start, range.end]);
  const incomeMinor = dashboard.transactions
    .filter((item) => item.kind === "income" && item.currency_code === currency && item.date >= range.start && item.date <= range.end && !item.planned)
    .reduce((sum, item) => sum + item.amount_minor, 0);
  const expenseMinor = categoryTotals.reduce((sum, item) => sum + item.amount, 0);
  const chartCategories = categoryTotals.length > 6
    ? [
        ...categoryTotals.slice(0, 5).map((item) => ({ ...item, key: `category:${item.label}` })),
        { key: "remaining", label: "Remaining categories", amount: categoryTotals.slice(5).reduce((sum, item) => sum + item.amount, 0) },
      ]
    : categoryTotals.map((item) => ({ ...item, key: `category:${item.label}` }));
  const recent = useMemo(
    () => timelineItems(dashboard.transactions, dashboard.transfers, savedActivity?.id ?? pinnedActivityId ?? undefined, Number.POSITIVE_INFINITY)
      .filter((item) => !item.planned)
      .slice(0, 12),
    [dashboard.transactions, dashboard.transfers, savedActivity?.id, pinnedActivityId],
  );
  const upcoming = useMemo(
    () => timelineItems(dashboard.transactions, dashboard.transfers, undefined, Number.POSITIVE_INFINITY)
      .filter((item) => item.planned)
      .sort((left, right) => left.date.localeCompare(right.date) || left.createdAt.localeCompare(right.createdAt))
      .slice(0, 12),
    [dashboard.transactions, dashboard.transfers],
  );
  const rangeText = shortDateRange(range.start, range.end);
  const dateGroups = new Map<string, TimelineItem[]>();
  for (const item of recent) {
    const group = dateGroups.get(item.date);
    if (group) group.push(item);
    else dateGroups.set(item.date, [item]);
  }
  const upcomingDateGroups = new Map<string, TimelineItem[]>();
  for (const item of upcoming) {
    const group = upcomingDateGroups.get(item.date);
    if (group) group.push(item);
    else upcomingDateGroups.set(item.date, [item]);
  }
  const anyPostedActivity = recent.length > 0;

  useEffect(() => {
    if (!savedActivity) return;
    if (!recent.some((item) => item.id === savedActivity.id)) return;
    const frame = requestAnimationFrame(() => {
      setPinnedActivityId(savedActivity.id);
      document.getElementById("home-heading")?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [savedActivity, recent]);

  return (
    <View nativeID="home-workspace" style={styles.workspace}>
      <View nativeID="home-heading" style={styles.header}>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" aria-level={1} nativeID="route-heading" style={styles.title}>Home</Text>
          <Text style={styles.note}>Welcome back, {dashboard.preferred_name}.</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onOpenSettings} style={styles.iconButton}>
            <Svg width={21} height={21} viewBox="0 0 24 24" accessible={false}>
              <Path d="M12 8.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4Zm0-5.3 1.2 1.1a8.2 8.2 0 0 1 2 .8l1.6-.4 1.4 2.4-.9 1.3c.3.7.5 1.4.5 2.1l1.1 1.2-1.1 2.5-1.7.1a8.2 8.2 0 0 1-1.6 1.2l-.4 1.7h-2.8l-.8-1.5a8.2 8.2 0 0 1-2-.8l-1.6.4-1.4-2.4.9-1.3a7.8 7.8 0 0 1-.5-2.1L4.8 8.1l1.1-2.5 1.7-.1a8.2 8.2 0 0 1 1.6-1.2l.4-1.7Z" fill="none" stroke="var(--kuwi-accent-text)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Pressable>
        </View>
      </View>

      <View nativeID="home-net-worth" style={styles.netWorthCard}>
        <View style={styles.netWorthIntro}>
          <View style={styles.netWorthCopy}>
          <Text accessibilityRole="header" aria-level={2} style={styles.netWorthTitle}>Net worth</Text>
            <Text style={styles.netWorthNote}>Across your accounts</Text>
          </View>
          <KoalaMascot testID="home-mascot" size={88} />
        </View>
        {netWorthByCurrency.size ? (
          <View style={styles.netWorthTotals}>
            {[...netWorthByCurrency].map(([code, total]) => (
              <View key={code} style={styles.netWorthRow}>
                <View style={styles.netWorthCurrencyCopy}>
                  <Text style={styles.netWorthCurrency}>{code}</Text>
                  <Text style={styles.netWorthDetail}>You have {balancesHidden ? "••••••" : formattedMoney(total.have, code, dashboard.accounts.find((account) => account.currency_code === code)?.decimal_places ?? 2)}</Text>
                  {total.owe > 0 ? <Text style={styles.netWorthDetail}>You owe {balancesHidden ? "••••••" : formattedMoney(total.owe, code, dashboard.accounts.find((account) => account.currency_code === code)?.decimal_places ?? 2)}</Text> : null}
                </View>
                <Text accessibilityLabel={balancesHidden ? `${code} net worth hidden` : undefined} style={styles.netWorthAmount}>
                  {balancesHidden ? "••••••" : formattedMoney(total.have - total.owe, code, dashboard.accounts.find((account) => account.currency_code === code)?.decimal_places ?? 2)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.netWorthNote}>Add a wallet to see your balances here.</Text>
        )}
        {netWorthByCurrency.size > 1 ? <Text style={styles.netWorthNote}>Each currency is shown separately.</Text> : null}
      </View>

      <View nativeID="home-overview" style={styles.overview}>
      <View nativeID="home-recent" style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>Recent activity</Text>
          <Pressable accessibilityRole="button" onPress={onOpenAllActivity} style={styles.backAction}>
            <ActionLabel icon="history"><Text style={styles.smallActionText}>All activity</Text></ActionLabel>
          </Pressable>
        </View>
        {!anyPostedActivity ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No posted activity yet</Text>
            <Text style={styles.note}>{dashboard.accounts.length ? "Posted entries will appear here. Future entries are listed under Upcoming." : "Add an account in Wallet to start tracking activity."}</Text>
            {!dashboard.accounts.length ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Add an account" onPress={onOpenWallet} style={[styles.primaryButton, styles.iconOnlyButton]}>
                <ActionIcon name="add" color="var(--kuwi-accent-on)" />
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.timeline}>
            {[...dateGroups].map(([date, items]) => (
              <View key={date} style={styles.timelineDay}>
                <Text style={styles.dateHeading}>{dateLabel(date)}</Text>
                {items.map((item) => (
                  <Pressable
                    key={item.id}
                    nativeID={`home-activity-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.planned ? "Planned" : "Posted"} ${item.kind}, ${item.title}, ${item.amount}, ${item.subtitle}, ${dateLabel(item.date)}`}
                    onPress={() => onOpenHistory(item.accountId, item.id)}
                    style={styles.timelineItem}
                  >
                    <View style={styles.timelineMark}>
                      <View style={[styles.timelineDot, item.kind === "income" ? styles.incomeDot : item.kind === "transfer" ? styles.transferDot : styles.expenseDot]} />
                      <View style={styles.timelineLine} />
                    </View>
                    <View style={styles.timelineCopy}>
                      <View style={styles.timelineHeading}>
                        <Text style={styles.timelineTitle}>{item.title}</Text>
                        <Text style={[styles.timelineAmount, item.kind === "income" && styles.incomeAmount]}>{item.amount}</Text>
                      </View>
                      <Text style={styles.note} numberOfLines={2}>{item.subtitle}</Text>
                      <Text style={item.planned ? styles.plannedLabel : styles.postedLabel}>{item.planned ? "Planned" : "Posted"}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        )}
      </View>
      {upcoming.length ? (
        <View nativeID="home-upcoming" style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>Upcoming</Text>
            <Text style={styles.note}>{upcoming.length} planned {upcoming.length === 1 ? "entry" : "entries"}</Text>
          </View>
          <View style={styles.timeline}>
            {[...upcomingDateGroups].map(([date, items]) => (
              <View key={date} style={styles.timelineDay}>
                <Text style={styles.dateHeading}>{dateLabel(date)}</Text>
                {items.map((item) => (
                  <Pressable
                    key={item.id}
                    nativeID={`home-upcoming-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Planned ${item.kind}, ${item.title}, ${item.amount}, ${item.subtitle}, ${dateLabel(item.date)}`}
                    onPress={() => onOpenHistory(item.accountId, item.id)}
                    style={styles.timelineItem}
                  >
                    <View style={styles.timelineMark}><View style={[styles.timelineDot, item.kind === "income" ? styles.incomeDot : styles.expenseDot]} /></View>
                    <View style={styles.timelineCopy}>
                      <View style={styles.timelineHeading}>
                        <Text style={styles.timelineTitle}>{item.title}</Text>
                        <Text style={[styles.timelineAmount, item.kind === "income" && styles.incomeAmount]}>{item.amount}</Text>
                      </View>
                      <Text style={styles.note} numberOfLines={2}>{item.subtitle}</Text>
                      <Text style={styles.plannedLabel}>Planned</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View nativeID="home-spending" style={[styles.summary, compact && styles.summaryCompact]}>
        <View accessibilityRole="group" accessibilityLabel="Spending period for summary and details" style={styles.periods}>
          {periodOptions.map((option) => (
            <Pressable key={option.key} accessibilityRole="button" aria-pressed={period === option.key} onPress={() => setPeriod(option.key)} style={[styles.periodButton, period === option.key && styles.periodSelected]}>
              <Text style={[styles.periodText, period === option.key && styles.periodTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.summaryLabel}>{period === "weekly" ? "Spending this week" : `Spending this ${period === "daily" ? "day" : "month"}`}</Text>
        <Text testID="home-summary-range" style={styles.summaryDetail}>{rangeText}</Text>
        <Text accessibilityLabel={`${formattedMoney(expenseMinor, currency, decimalPlaces)} ${currency}`} style={[styles.summaryAmount, compact && styles.summaryAmountCompact]}>
          {formattedMoney(expenseMinor, currency, decimalPlaces)}
        </Text>
        <View accessibilityRole="group" accessibilityLabel={`Spending currency ${currency}`} style={styles.summaryCurrencyRow}>
          <Text style={styles.currencyText}>{currency}</Text>
          {availableCurrencies.length > 1 ? (
            <View accessibilityRole="group" accessibilityLabel="Currency" style={styles.currencies}>
              {availableCurrencies.map((code) => (
                <Pressable key={code} accessibilityRole="button" accessibilityLabel={`Currency ${code}`} aria-pressed={currency === code} onPress={() => setCurrency(code)} style={[styles.currencyButton, currency === code && styles.currencySelected]}>
                  <Text style={[styles.currencyText, currency === code && styles.periodTextSelected]}>{code}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
        {dashboard.transactions.some((item) => item.currency_code === currency && item.planned)
          ? <Text style={styles.summaryNote}>Planned activity is excluded.</Text>
          : null}
      </View>

      </View>

      <View nativeID="home-spending-details" style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>Spending details</Text>
        </View>
        <Text style={styles.note}>For {rangeText}</Text>
        <View style={styles.secondarySummary}>
          <View style={styles.secondarySummaryRow}><Text style={styles.note}>Income</Text><Text style={styles.categoryAmount}>{formattedMoney(incomeMinor, currency, decimalPlaces)}</Text></View>
          <View style={styles.secondarySummaryRow}><Text style={styles.note}>Expenses</Text><Text style={styles.categoryAmount}>{formattedMoney(expenseMinor, currency, decimalPlaces)}</Text></View>
          <Text style={styles.note}>Income and expenses in {currency}</Text>
        </View>
        {categoryTotals.length ? (
          <View style={styles.chartCard}>
            <SpendingChart categories={chartCategories} />
            <View style={styles.categoryList}>
              {chartCategories.map((item, index) => (
                <View key={item.key}>
                  <View style={styles.categoryRow}>
                    <View style={[styles.dot, { backgroundColor: palette[index % palette.length] }]} />
                    <Text style={styles.categoryName}>{item.label}</Text>
                    <Text style={styles.categoryAmount}>{formattedMoney(item.amount, currency, decimalPlaces)}</Text>
                  </View>
                  {item.key === "remaining" ? (
                    <View style={styles.remainingDetails}>
                      {categoryTotals.slice(5).map((remaining) => (
                        <View key={remaining.label} style={styles.remainingRow}>
                          <Text style={styles.remainingName}>{remaining.label}</Text>
                          <Text style={styles.categoryAmount}>{formattedMoney(remaining.amount, currency, decimalPlaces)}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.emptySpending}>
            <View style={styles.emptySpendingIcon}><SpendingEmptyIcon /></View>
            <View style={styles.emptySpendingCopy}>
              <Text style={styles.emptyTitle}>No spending yet</Text>
              <Text style={styles.note}>
                {dashboard.accounts.length
                  ? "Add an expense during this period to see your categories here."
                  : "Add a wallet before tracking expenses."}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dashboard.accounts.length ? "Add expense" : "Add a wallet"}
              onPress={dashboard.accounts.length ? onAddTransaction : onOpenWallet}
              style={[styles.primaryButton, !dashboard.accounts.length && styles.iconOnlyButton]}
            >
              {dashboard.accounts.length ? (
                <ActionLabel icon="expense" color="var(--kuwi-accent-on)"><Text style={styles.primaryButtonText}>Add expense</Text></ActionLabel>
              ) : <ActionIcon name="add" color="var(--kuwi-accent-on)" />}
            </Pressable>
          </View>
        )}
        {availableCurrencies.length > 1 ? <Text style={styles.note}>Other currencies are totaled separately.</Text> : null}
      </View>
    </View>
  );
}

/** Show every transaction and transfer with account and posting filters.
 * @param dashboard - Complete finance history and the accounts it references.
 * @param onOpenHistory - Opens the matching account history focused on this row.
 * @param onEdit - Opens an expense or income editor directly from the list.
 * @param confirmation - Reports the result of the last edit or quick entry on this screen.
 * @param onBack - Returns to Home.
 */
export function AllActivityWorkspace({
  dashboard,
  onOpenHistory,
  onEdit,
  onLog,
}: {
  dashboard: HomeDashboard;
  onOpenHistory: (accountId: string, transactionId?: string) => void;
  onEdit: (accountId: string, transactionId: string) => void;
  onLog: (accountId: string, transactionId: string) => void;
}) {
  const [accountId, setAccountId] = useState("all");
  const [status, setStatus] = useState<"all" | "planned" | "posted">("all");
  const [visibleCount, setVisibleCount] = useState(activityPageSize);
  const activity = useMemo(
    () => timelineItems(dashboard.transactions, dashboard.transfers, undefined, Number.POSITIVE_INFINITY)
      .filter((item) => accountId === "all" || item.accountId === accountId || item.relatedAccountId === accountId)
      .filter((item) => status === "all" || (status === "planned" ? item.planned : !item.planned)),
    [dashboard.transactions, dashboard.transfers, accountId, status],
  );
  const accountName = dashboard.accounts.find((account) => account.id === accountId)?.name;
  const duplicateAccountNames = new Set(dashboard.accounts
    .filter((account, index, accounts) => accounts.some((other, otherIndex) => otherIndex !== index && other.name === account.name))
    .map((account) => account.name));
  const visibleActivity = activity.slice(0, visibleCount);
  const dateGroups = new Map<string, TimelineItem[]>();
  for (const item of visibleActivity) {
    const group = dateGroups.get(item.date);
    if (group) group.push(item);
    else dateGroups.set(item.date, [item]);
  }

  return (
    <View style={styles.workspace}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" nativeID="route-heading" style={styles.title}>All activity</Text>
        </View>
      </View>

      <View style={styles.activityFilter}>
        <Text style={styles.filterLabel}>Wallet</Text>
        {createElement("select", {
          "aria-label": "Wallet filter",
          value: accountId,
          onChange: (event: { currentTarget: { value: string } }) => {
            setVisibleCount(activityPageSize);
            setAccountId(event.currentTarget.value);
          },
          style: {
            boxSizing: "border-box", width: "100%", maxWidth: 480, minHeight: 48,
            padding: 12, border: "1px solid var(--kuwi-field-boundary)", borderRadius: 12,
            color: ink, backgroundColor: "var(--kuwi-surface)", fontSize: 16,
          },
        },
        createElement("option", { value: "all" }, "All wallets"),
        ...dashboard.accounts.map((account, index) => createElement(
          "option",
          { key: account.id, value: account.id },
          `${account.name} · ${account.currency_code} · ${account.type === "assets" ? "Assets" : account.type === "credit" ? "Credit" : "Debit"}${duplicateAccountNames.has(account.name) ? ` · Account ${index + 1}` : ""}`,
        )))}
      </View>

      <View style={styles.activityFilter}>
        <Text style={styles.filterLabel}>Status</Text>
        <View accessibilityRole="group" accessibilityLabel="Filter by status" style={styles.filterOptions}>
          {([
            ["all", "All activity"],
            ["planned", "Planned"],
            ["posted", "Posted"],
          ] as const).map(([value, label]) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: status === value }}
              aria-pressed={status === value}
              onPress={() => { setVisibleCount(activityPageSize); setStatus(value); }}
              style={[styles.filterOption, status === value && styles.filterSelected]}
            >
              <Text style={[styles.filterText, status === value && styles.filterTextSelected]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Text style={styles.note}>
        {activity.length} {activity.length === 1 ? "entry" : "entries"}{accountName ? ` · ${accountName}` : ""}
      </Text>
      {activity.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>{status === "planned" ? "No planned entries" : accountId !== "all" ? `No activity in ${accountName}` : "No activity yet"}</Text>
          <Text style={styles.note}>
            {status === "planned" ? "Future dated entries will appear here until you log them." : "Try another wallet or status filter."}
          </Text>
        </View>
      ) : (
        <View style={styles.timeline}>
          {[...dateGroups].map(([date, items]) => (
            <View key={date} style={styles.timelineDay}>
              <Text style={styles.dateHeading}>{dateLabel(date)}</Text>
              {items.map((item) => {
                const { editId } = item;
                const openItem = () => {
                  if (editId && !item.planned) onEdit(item.accountId, editId);
                  else onOpenHistory(relatedAccount, item.id);
                };
                const relatedAccount = accountId !== "all" && item.relatedAccountId === accountId
                  ? accountId
                  : item.accountId;
                return (
                  <View key={item.id} style={styles.actionRow}>
                  <Pressable
                    nativeID={`activity-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.planned ? "Planned" : "Posted"} ${item.kind}, ${item.title}, ${item.amount}, ${item.subtitle}, ${dateLabel(item.date)}`}
                    onPress={openItem}
                    style={[styles.timelineItem, styles.actionRowContent]}
                  >
                    <View style={styles.timelineMark}>
                      <View style={[styles.timelineDot, item.kind === "income" ? styles.incomeDot : item.kind === "transfer" ? styles.transferDot : styles.expenseDot]} />
                      <View style={styles.timelineLine} />
                    </View>
                    <View style={styles.timelineCopy}>
                      <View style={styles.timelineHeading}>
                        <Text style={styles.timelineTitle}>{item.title}</Text>
                        <Text style={[styles.timelineAmount, item.kind === "income" && styles.incomeAmount]}>{item.amount}</Text>
                      </View>
                      <Text style={styles.note} numberOfLines={2}>{item.subtitle}</Text>
                      <Text style={item.planned ? styles.plannedLabel : styles.postedLabel}>{item.planned ? "Planned" : "Posted"}</Text>
                    </View>
                  </Pressable>
                  {editId ? (
                    item.planned ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Log ${item.title}`} onPress={() => onLog(item.accountId, editId)} style={styles.editAction}>
                        <ActionLabel icon="check"><Text style={styles.smallActionText}>Log</Text></ActionLabel>
                      </Pressable>
                    ) : (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.title}`} onPress={() => onEdit(item.accountId, editId)} style={styles.editAction}>
                        <ActionIcon name="edit" />
                      </Pressable>
                    )
                  ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
      {visibleCount < activity.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setVisibleCount((current) => Math.min(current + activityPageSize, activity.length))}
          style={styles.backAction}
        >
          <ActionLabel icon="down"><Text style={styles.smallActionText}>Show older activity</Text></ActionLabel>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  workspace: { gap: 22 },
  overview: { gap: 20 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionRowContent: { flex: 1, minWidth: 0 },
  editAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, backgroundColor: "var(--kuwi-selected)" },
  header: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: "var(--kuwi-selected)" },
  headerCopy: { flex: 1, minWidth: 160, gap: 2 },
  title: { color: ink, fontFamily: "system-ui", fontSize: 32, lineHeight: 38, fontWeight: "800" },
  netWorthCard: { gap: 10, padding: 18, borderRadius: 26, backgroundColor: "var(--kuwi-summary)" },
  netWorthIntro: { minHeight: 80, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  netWorthCopy: { flex: 1, gap: 4 },
  netWorthTitle: { color: ink, fontSize: 24, lineHeight: 30, fontWeight: "800" },
  netWorthNote: { color: "var(--kuwi-secondary-text)", fontSize: 14, lineHeight: 20 },
  netWorthTotals: { gap: 10 },
  netWorthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: "var(--kuwi-divider)" },
  netWorthCurrencyCopy: { flex: 1, gap: 2 },
  netWorthCurrency: { color: "var(--kuwi-secondary-text)", fontSize: 12, lineHeight: 17, fontWeight: "800", letterSpacing: 0.4 },
  netWorthAmount: { flexShrink: 1, color: ink, fontSize: 27, lineHeight: 34, fontWeight: "800", fontVariant: ["tabular-nums"] },
  netWorthDetail: { color: "var(--kuwi-secondary-text)", fontSize: 13, lineHeight: 18 },
  section: { gap: 12 },
  summary: { gap: 8, padding: 24, borderRadius: 26, backgroundColor: "var(--kuwi-summary)" },
  summaryCompact: { padding: 18 },
  summaryLabel: { color: "var(--kuwi-secondary-text)", fontSize: 15, lineHeight: 21, fontWeight: "600" },
  summaryAmount: { flexShrink: 1, color: ink, fontFamily: "system-ui", fontSize: 42, lineHeight: 48, fontWeight: "900", fontVariant: ["tabular-nums"] },
  summaryAmountCompact: { fontSize: 34, lineHeight: 40 },
  summaryDetail: { color: "var(--kuwi-secondary-text)", fontSize: 14, lineHeight: 20 },
  summaryNote: { color: "var(--kuwi-secondary-text)", fontSize: 12, lineHeight: 18 },
  summaryCurrencyRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  sectionHeading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  sectionTitle: { color: ink, fontFamily: "system-ui", fontSize: 20, lineHeight: 26, fontWeight: "800" },
  note: { color: "var(--kuwi-secondary-text)", fontSize: 14, lineHeight: 21 },
  periods: { alignSelf: "flex-start", flexDirection: "row", padding: 4, borderRadius: 999, backgroundColor: "var(--kuwi-selected)" },
  periodButton: { alignItems: "center", minHeight: 44, justifyContent: "center", paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999 },
  periodSelected: { backgroundColor: "var(--kuwi-surface)" },
  periodText: { color: "var(--kuwi-secondary-text)", fontSize: 14, lineHeight: 20, fontWeight: "600" },
  periodTextSelected: { color: ink },
  currencies: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  currencyButton: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, backgroundColor: "var(--kuwi-surface)" },
  currencySelected: { backgroundColor: "var(--kuwi-selected)" },
  currencyText: { color: ink, fontSize: 13, fontWeight: "700" },
  secondarySummary: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: card },
  secondarySummaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  chartCard: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 18, padding: 16, borderRadius: 20, backgroundColor: card },
  categoryList: { flex: 1, minWidth: 175, gap: 10 },
  categoryRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  remainingDetails: { gap: 4, marginTop: 6, marginLeft: 18 },
  remainingRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  remainingName: { flex: 1, color: "var(--kuwi-secondary-text)", fontSize: 13, lineHeight: 19 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  categoryName: { flex: 1, color: ink, fontSize: 14, lineHeight: 20 },
  categoryAmount: { color: ink, fontSize: 14, lineHeight: 20, fontWeight: "600", fontVariant: ["tabular-nums"] },
  emptyCard: { alignItems: "flex-start", gap: 12, padding: 18, borderRadius: 18, backgroundColor: card },
  emptySpending: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14, padding: 18, borderRadius: 18, backgroundColor: card },
  emptySpendingIcon: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: "var(--kuwi-selected)" },
  emptySpendingCopy: { flex: 1, minWidth: 150, gap: 4 },
  emptyTitle: { color: ink, fontSize: 18, lineHeight: 24, fontWeight: "700" },
  backAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: "var(--kuwi-selected)" },
  smallActionText: { color: ink, fontSize: 14, lineHeight: 20, fontWeight: "700" },
  activityFilter: { gap: 8 },
  filterLabel: { color: ink, fontSize: 14, lineHeight: 20, fontWeight: "700" },
  filterOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filterOption: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: card },
  filterSelected: { backgroundColor: "var(--kuwi-selected)" },
  filterText: { color: "var(--kuwi-secondary-text)", fontSize: 14, lineHeight: 20, fontWeight: "600" },
  filterTextSelected: { color: ink },
  timeline: { gap: 18 },
  timelineDay: { gap: 4 },
  dateHeading: { color: "var(--kuwi-secondary-text)", fontSize: 13, lineHeight: 19, fontWeight: "700", paddingTop: 6 },
  saveAnnouncement: { color: "var(--kuwi-success-fg)", backgroundColor: "var(--kuwi-selected)", borderWidth: 1, borderColor: "var(--kuwi-border)", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, lineHeight: 21, fontWeight: "700" },
  timelineItem: { flexDirection: "row", gap: 12, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: "var(--kuwi-divider)" },
  timelineMark: { alignItems: "center", width: 14, paddingTop: 5 },
  timelineDot: { width: 10, height: 10, borderRadius: 5 },
  incomeDot: { backgroundColor: "var(--kuwi-success-fg)" },
  expenseDot: { backgroundColor: "var(--kuwi-accent-text)" },
  transferDot: { backgroundColor: "var(--kuwi-chart-4)" },
  timelineLine: { flex: 1, width: 2, marginTop: 5, backgroundColor: "var(--kuwi-divider)" },
  timelineCopy: { flex: 1, minWidth: 0, gap: 5 },
  timelineHeading: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6 },
  timelineTitle: { flex: 1, minWidth: 95, color: ink, fontSize: 15, lineHeight: 21, fontWeight: "700" },
  timelineAmount: { flexShrink: 1, color: ink, fontSize: 15, lineHeight: 21, fontWeight: "700", fontVariant: ["tabular-nums"] },
  incomeAmount: { color: "var(--kuwi-success-fg)" },
  plannedLabel: { alignSelf: "flex-start", color: "var(--kuwi-warning-fg)", fontSize: 12, lineHeight: 17, fontWeight: "700", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: "var(--kuwi-warning-bg)" },
  postedLabel: { alignSelf: "flex-start", color: "var(--kuwi-secondary-text)", fontSize: 12, lineHeight: 17, fontWeight: "600" },
  primaryButton: { alignSelf: "flex-start", alignItems: "center", paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999, backgroundColor: "var(--kuwi-accent-button)" },
  iconOnlyButton: { width: 44, height: 44, justifyContent: "center", paddingVertical: 0, paddingHorizontal: 0 },
  headerAction: { alignItems: "center", paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999, backgroundColor: "var(--kuwi-accent-button)" },
  primaryButtonText: { color: "var(--kuwi-accent-on)", fontSize: 15, lineHeight: 21, fontWeight: "700" },
});

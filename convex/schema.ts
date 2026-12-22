import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const currencyCode = v.union(
  v.literal("PHP"),
  v.literal("USD"),
  v.literal("EUR"),
  v.literal("GBP"),
  v.literal("JPY"),
  v.literal("TWD"),
);

export const provider = v.union(
  v.literal("bpi"), v.literal("gcash"), v.literal("maya"),
  v.literal("gotyme"), v.literal("rcbc"), v.literal("metrobank"),
);

const accountType = v.union(v.literal("debit"), v.literal("assets"), v.literal("credit"));

export default defineSchema({
  profiles: defineTable({
    clerkId: v.string(),
    preferredName: v.string(),
    preferredCurrency: currencyCode,
    createdAt: v.number(),
  }).index("by_clerk_id", ["clerkId"]),

  accounts: defineTable({
    ownerId: v.string(),
    name: v.string(),
    accountType,
    provider: v.optional(provider),
    currencyCode,
    creditLimitMinor: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_owner", ["ownerId"]),

  accountAdjustments: defineTable({
    accountId: v.id("accounts"),
    amountMinor: v.number(),
    adjustmentType: v.literal("initial"),
    createdAt: v.number(),
  }).index("by_account", ["accountId"]),

  accountOperations: defineTable({
    ownerId: v.string(),
    operationId: v.string(),
    requestFingerprint: v.string(),
    accountId: v.id("accounts"),
    createdAt: v.number(),
  }).index("by_owner_operation", ["ownerId", "operationId"]),

  expenseCategories: defineTable({
    ownerId: v.string(),
    slug: v.string(),
    label: v.string(),
    sortOrder: v.number(),
  }).index("by_owner_order", ["ownerId", "sortOrder"]),

  expenses: defineTable({
    accountId: v.id("accounts"),
    categoryId: v.id("expenseCategories"),
    amountMinor: v.number(),
    date: v.string(),
    note: v.optional(v.string()),
    planned: v.boolean(),
    revision: v.optional(v.number()),
    voided: v.optional(v.boolean()),
    createdAt: v.number(),
  }).index("by_account_date", ["accountId", "date"]),

  expenseOperations: defineTable({
    ownerId: v.string(),
    operationId: v.string(),
    requestFingerprint: v.string(),
    expenseId: v.id("expenses"),
    createdAt: v.number(),
  }).index("by_owner_operation", ["ownerId", "operationId"]),
});

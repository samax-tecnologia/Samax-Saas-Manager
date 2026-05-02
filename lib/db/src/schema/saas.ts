import { pgTable, text, serial, timestamp, real, integer, boolean, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const saasSubscriptionsTable = pgTable(
  "saas_subscriptions",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    vendor: text("vendor").notNull(),
    category: text("category").notNull(),
    plan: text("plan").notNull(),
    monthlyCost: real("monthly_cost").notNull(),
    renewalDate: text("renewal_date").notNull(),
    status: text("status").notNull().default("active"),
    ownerName: text("owner_name").notNull(),
    logoUrl: text("logo_url"),
    iconName: text("icon_name").notNull().default("cloud_sync"),
    iconColor: text("icon_color").notNull().default("text-primary"),
    iconBg: text("icon_bg").notNull().default("bg-surface-container"),
    totalSeats: integer("total_seats").notNull().default(0),
    emailDomain: text("email_domain"),
    notifyEmailOverride: text("notify_email_override"),
    notificationsEnabled: boolean("notifications_enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("saas_email_domain_idx").on(t.emailDomain)],
);

export const saasUsersTable = pgTable("saas_users", {
  id: serial("id").primaryKey(),
  saasId: integer("saas_id").notNull().references(() => saasSubscriptionsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const saasBillingRecordsTable = pgTable("saas_billing_records", {
  id: serial("id").primaryKey(),
  saasId: integer("saas_id").notNull().references(() => saasSubscriptionsTable.id, { onDelete: "cascade" }),
  amount: real("amount").notNull(),
  billingDate: text("billing_date").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull().default("paid"),
  source: text("source").notNull().default("manual"),
  invoiceNumber: text("invoice_number"),
  periodStart: text("period_start"),
  periodEnd: text("period_end"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailImportsTable = pgTable(
  "email_imports",
  {
    id: serial("id").primaryKey(),
    messageId: text("message_id").notNull().unique(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    fromEmail: text("from_email").notNull(),
    fromName: text("from_name"),
    subject: text("subject").notNull().default(""),
    rawText: text("raw_text").notNull().default(""),
    pdfText: text("pdf_text"),
    parsedStatus: text("parsed_status").notNull().default("pending"),
    saasId: integer("saas_id").references(() => saasSubscriptionsTable.id, { onDelete: "set null" }),
    billingRecordId: integer("billing_record_id").references(() => saasBillingRecordsTable.id, { onDelete: "set null" }),
    extractedData: jsonb("extracted_data"),
    extractionQuality: integer("extraction_quality"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("email_imports_status_idx").on(t.parsedStatus)],
);

export const insertSaasSchema = createInsertSchema(saasSubscriptionsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertSaas = z.infer<typeof insertSaasSchema>;
export type SaasSubscription = typeof saasSubscriptionsTable.$inferSelect;

export const insertSaasUserSchema = createInsertSchema(saasUsersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSaasUser = z.infer<typeof insertSaasUserSchema>;
export type SaasUser = typeof saasUsersTable.$inferSelect;

export const insertSaasBillingSchema = createInsertSchema(saasBillingRecordsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSaasBilling = z.infer<typeof insertSaasBillingSchema>;
export type SaasBillingRecord = typeof saasBillingRecordsTable.$inferSelect;

export const insertEmailImportSchema = createInsertSchema(emailImportsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertEmailImport = z.infer<typeof insertEmailImportSchema>;
export type EmailImport = typeof emailImportsTable.$inferSelect;

/**
 * Singleton settings row (we always operate on `id = 1`).
 * Holds the global recipient + toggles for "needs review" notifications and
 * the public app base URL used to build the deep-link in the email body.
 */
export const notificationSettingsTable = pgTable("notification_settings", {
  id: integer("id").primaryKey().default(1),
  notifyEmail: text("notify_email"),
  notifyOnUnmatched: boolean("notify_on_unmatched").notNull().default(true),
  notifyOnFailed: boolean("notify_on_failed").notNull().default(true),
  appBaseUrl: text("app_base_url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type NotificationSettings = typeof notificationSettingsTable.$inferSelect;

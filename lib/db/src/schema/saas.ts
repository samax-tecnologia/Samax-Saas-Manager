import { pgTable, text, serial, timestamp, real, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const saasSubscriptionsTable = pgTable("saas_subscriptions", {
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
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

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
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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

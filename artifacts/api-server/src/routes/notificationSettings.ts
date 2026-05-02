import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import {
  db,
  notificationSettingsTable,
  saasSubscriptionsTable,
  type NotificationSettings,
} from "@workspace/db";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const SINGLETON_ID = 1;

interface PublicSettings {
  notifyEmail: string | null;
  notifyOnUnmatched: boolean;
  notifyOnFailed: boolean;
  appBaseUrl: string | null;
}

function toPublic(row: NotificationSettings): PublicSettings {
  return {
    notifyEmail: row.notifyEmail,
    notifyOnUnmatched: row.notifyOnUnmatched,
    notifyOnFailed: row.notifyOnFailed,
    appBaseUrl: row.appBaseUrl,
  };
}

async function ensureSettings(): Promise<NotificationSettings> {
  const [existing] = await db
    .select()
    .from(notificationSettingsTable)
    .where(eq(notificationSettingsTable.id, SINGLETON_ID));
  if (existing) return existing;
  const [created] = await db
    .insert(notificationSettingsTable)
    .values({ id: SINGLETON_ID })
    .onConflictDoNothing({ target: notificationSettingsTable.id })
    .returning();
  if (created) return created;
  // Lost the race; re-read.
  const [row] = await db
    .select()
    .from(notificationSettingsTable)
    .where(eq(notificationSettingsTable.id, SINGLETON_ID));
  if (!row) throw new Error("Failed to load notification settings");
  return row;
}

function normalizeEmail(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Loose email validation; the store accepts any string but we want to reject
  // obvious typos before the user wonders why no email arrives.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return undefined;
  return trimmed;
}

function normalizeUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return undefined;
    return trimmed.replace(/\/+$/, "");
  } catch {
    return undefined;
  }
}

router.get("/notification-settings", async (_req, res): Promise<void> => {
  const settings = await ensureSettings();
  res.json(toPublic(settings));
});

router.patch("/notification-settings", async (req, res): Promise<void> => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const update: Partial<NotificationSettings> = {};

  if ("notifyEmail" in body) {
    const v = normalizeEmail(body["notifyEmail"]);
    if (v === undefined) {
      res.status(400).json({ error: "notifyEmail must be a valid email or null" });
      return;
    }
    update.notifyEmail = v;
  }
  if ("notifyOnUnmatched" in body) {
    if (typeof body["notifyOnUnmatched"] !== "boolean") {
      res.status(400).json({ error: "notifyOnUnmatched must be boolean" });
      return;
    }
    update.notifyOnUnmatched = body["notifyOnUnmatched"];
  }
  if ("notifyOnFailed" in body) {
    if (typeof body["notifyOnFailed"] !== "boolean") {
      res.status(400).json({ error: "notifyOnFailed must be boolean" });
      return;
    }
    update.notifyOnFailed = body["notifyOnFailed"];
  }
  if ("appBaseUrl" in body) {
    const v = normalizeUrl(body["appBaseUrl"]);
    if (v === undefined) {
      res.status(400).json({ error: "appBaseUrl must be a valid http(s) URL or null" });
      return;
    }
    update.appBaseUrl = v;
  }

  await ensureSettings();
  if (Object.keys(update).length > 0) {
    await db
      .update(notificationSettingsTable)
      .set(update)
      .where(eq(notificationSettingsTable.id, SINGLETON_ID));
  }
  const [row] = await db
    .select()
    .from(notificationSettingsTable)
    .where(eq(notificationSettingsTable.id, SINGLETON_ID));
  if (!row) {
    res.status(500).json({ error: "Settings disappeared" });
    return;
  }
  logger.info({ keys: Object.keys(update) }, "notification-settings updated");
  res.json(toPublic(row));
});

router.get("/saas-notifications", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: saasSubscriptionsTable.id,
      name: saasSubscriptionsTable.name,
      vendor: saasSubscriptionsTable.vendor,
      notifyEmailOverride: saasSubscriptionsTable.notifyEmailOverride,
      notificationsEnabled: saasSubscriptionsTable.notificationsEnabled,
    })
    .from(saasSubscriptionsTable)
    .orderBy(saasSubscriptionsTable.name);
  res.json({ items: rows });
});

router.patch("/saas/:id/notifications", async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const update: Record<string, unknown> = {};

  if ("notifyEmailOverride" in body) {
    const v = normalizeEmail(body["notifyEmailOverride"]);
    if (v === undefined) {
      res.status(400).json({ error: "notifyEmailOverride must be a valid email or null" });
      return;
    }
    update["notifyEmailOverride"] = v;
  }
  if ("notificationsEnabled" in body) {
    if (typeof body["notificationsEnabled"] !== "boolean") {
      res.status(400).json({ error: "notificationsEnabled must be boolean" });
      return;
    }
    update["notificationsEnabled"] = body["notificationsEnabled"];
  }

  if (Object.keys(update).length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  const [updated] = await db
    .update(saasSubscriptionsTable)
    .set(update)
    .where(eq(saasSubscriptionsTable.id, id))
    .returning({
      id: saasSubscriptionsTable.id,
      name: saasSubscriptionsTable.name,
      vendor: saasSubscriptionsTable.vendor,
      notifyEmailOverride: saasSubscriptionsTable.notifyEmailOverride,
      notificationsEnabled: saasSubscriptionsTable.notificationsEnabled,
    });

  if (!updated) {
    res.status(404).json({ error: "SaaS not found" });
    return;
  }
  res.json(updated);
});

export default router;

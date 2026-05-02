import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import {
  db,
  emailImportsTable,
  saasBillingRecordsTable,
  saasSubscriptionsTable,
} from "@workspace/db";
import { extractDomainFromEmail, processEmailImport } from "../lib/emailImportProcessor";
import { ExtractedFieldsSchema } from "../lib/extractor";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const ALLOWED_STATUSES = ["pending", "matched", "unmatched", "failed", "all"] as const;

function parseExtracted(value: unknown) {
  if (!value) return undefined;
  const parsed = ExtractedFieldsSchema.safeParse(value);
  if (!parsed.success) return undefined;
  return parsed.data;
}

router.get("/email-imports/summary", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      status: emailImportsTable.parsedStatus,
      count: sql<number>`count(*)::int`.as("count"),
    })
    .from(emailImportsTable)
    .groupBy(emailImportsTable.parsedStatus);

  const summary = { pending: 0, matched: 0, unmatched: 0, failed: 0, total: 0, needsReview: 0 };
  for (const row of rows) {
    if (row.status === "pending") summary.pending = row.count;
    else if (row.status === "matched") summary.matched = row.count;
    else if (row.status === "unmatched") summary.unmatched = row.count;
    else if (row.status === "failed") summary.failed = row.count;
    summary.total += row.count;
  }
  summary.needsReview = summary.unmatched + summary.failed;
  res.json(summary);
});

router.get("/email-imports", async (req, res): Promise<void> => {
  const statusRaw = (req.query["status"] as string | undefined) ?? "all";
  const status = (ALLOWED_STATUSES as readonly string[]).includes(statusRaw) ? statusRaw : "all";

  const baseQuery = db
    .select({
      id: emailImportsTable.id,
      receivedAt: emailImportsTable.receivedAt,
      fromEmail: emailImportsTable.fromEmail,
      fromName: emailImportsTable.fromName,
      subject: emailImportsTable.subject,
      parsedStatus: emailImportsTable.parsedStatus,
      saasId: emailImportsTable.saasId,
      saasName: saasSubscriptionsTable.name,
      billingRecordId: emailImportsTable.billingRecordId,
      extractedData: emailImportsTable.extractedData,
      extractionQuality: emailImportsTable.extractionQuality,
      errorMessage: emailImportsTable.errorMessage,
    })
    .from(emailImportsTable)
    .leftJoin(saasSubscriptionsTable, eq(emailImportsTable.saasId, saasSubscriptionsTable.id))
    .orderBy(desc(emailImportsTable.receivedAt));

  const rows = status === "all"
    ? await baseQuery
    : await baseQuery.where(eq(emailImportsTable.parsedStatus, status));

  const items = rows.map((row) => {
    const fields = parseExtracted(row.extractedData);
    return {
      id: row.id,
      receivedAt: row.receivedAt.toISOString(),
      fromEmail: row.fromEmail,
      fromName: row.fromName,
      subject: row.subject,
      parsedStatus: row.parsedStatus,
      saasId: row.saasId,
      saasName: row.saasName,
      billingRecordId: row.billingRecordId,
      vendor: fields?.vendor ?? null,
      amount: fields?.amount ?? null,
      currency: fields?.currency ?? null,
      billingDate: fields?.billingDate ?? null,
      periodStart: fields?.periodStart ?? null,
      periodEnd: fields?.periodEnd ?? null,
      invoiceNumber: fields?.invoiceNumber ?? null,
      extractionQuality: row.extractionQuality,
      errorMessage: row.errorMessage,
    };
  });

  res.json({ items });
});

router.get("/email-imports/:id", async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [row] = await db
    .select({
      imp: emailImportsTable,
      saasName: saasSubscriptionsTable.name,
    })
    .from(emailImportsTable)
    .leftJoin(saasSubscriptionsTable, eq(emailImportsTable.saasId, saasSubscriptionsTable.id))
    .where(eq(emailImportsTable.id, id));

  if (!row) {
    res.status(404).json({ error: "Import not found" });
    return;
  }

  res.json({
    id: row.imp.id,
    messageId: row.imp.messageId,
    receivedAt: row.imp.receivedAt.toISOString(),
    fromEmail: row.imp.fromEmail,
    fromName: row.imp.fromName,
    subject: row.imp.subject,
    rawText: row.imp.rawText,
    pdfText: row.imp.pdfText,
    parsedStatus: row.imp.parsedStatus,
    saasId: row.imp.saasId,
    saasName: row.saasName,
    billingRecordId: row.imp.billingRecordId,
    extractedData: parseExtracted(row.imp.extractedData) ?? null,
    extractionQuality: row.imp.extractionQuality,
    errorMessage: row.imp.errorMessage,
  });
});

router.delete("/email-imports/:id", async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [imp] = await db.select().from(emailImportsTable).where(eq(emailImportsTable.id, id));
  if (!imp) {
    res.status(204).end();
    return;
  }
  if (imp.billingRecordId) {
    await db
      .delete(saasBillingRecordsTable)
      .where(eq(saasBillingRecordsTable.id, imp.billingRecordId));
  }
  await db.delete(emailImportsTable).where(eq(emailImportsTable.id, id));
  res.status(204).end();
});

router.post("/email-imports/:id/assign", async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const saasId = Number(req.body?.saasId);
  if (!Number.isFinite(saasId)) {
    res.status(400).json({ error: "saasId is required" });
    return;
  }
  const rememberDomain = req.body?.rememberDomain === true;

  const [imp] = await db.select().from(emailImportsTable).where(eq(emailImportsTable.id, id));
  if (!imp) {
    res.status(404).json({ error: "Import not found" });
    return;
  }

  const [saas] = await db
    .select()
    .from(saasSubscriptionsTable)
    .where(eq(saasSubscriptionsTable.id, saasId));
  if (!saas) {
    res.status(404).json({ error: "SaaS not found" });
    return;
  }

  const fields = parseExtracted(imp.extractedData);
  if (!fields || fields.amount == null) {
    res.status(400).json({
      error: "This import has no extracted amount. Try retrying extraction first.",
    });
    return;
  }

  const billingDate = (fields.billingDate && /^\d{4}-\d{2}-\d{2}$/.test(fields.billingDate)
    ? fields.billingDate
    : imp.receivedAt.toISOString().slice(0, 10));

  const description =
    fields.description ?? `Fatura via email — ${saas.name}${fields.invoiceNumber ? ` (${fields.invoiceNumber})` : ""}`;

  const senderDomain = rememberDomain ? extractDomainFromEmail(imp.fromEmail) : null;

  const updated = await db.transaction(async (tx) => {
    if (imp.billingRecordId) {
      await tx
        .delete(saasBillingRecordsTable)
        .where(eq(saasBillingRecordsTable.id, imp.billingRecordId));
    }
    const [billingRecord] = await tx
      .insert(saasBillingRecordsTable)
      .values({
        saasId: saas.id,
        amount: fields.amount as number,
        billingDate,
        description,
        status: "paid",
        source: "email",
        invoiceNumber: fields.invoiceNumber ?? null,
        periodStart: (fields.periodStart && /^\d{4}-\d{2}-\d{2}$/.test(fields.periodStart)) ? fields.periodStart : null,
        periodEnd: (fields.periodEnd && /^\d{4}-\d{2}-\d{2}$/.test(fields.periodEnd)) ? fields.periodEnd : null,
      })
      .returning();

    if (senderDomain) {
      await tx
        .update(saasSubscriptionsTable)
        .set({ emailDomain: senderDomain })
        .where(eq(saasSubscriptionsTable.id, saas.id));
    }

    const [u] = await tx
      .update(emailImportsTable)
      .set({
        parsedStatus: "matched",
        saasId: saas.id,
        billingRecordId: billingRecord.id,
        errorMessage: null,
      })
      .where(eq(emailImportsTable.id, id))
      .returning();
    return u;
  });

  res.json({
    id: updated.id,
    messageId: updated.messageId,
    receivedAt: updated.receivedAt.toISOString(),
    fromEmail: updated.fromEmail,
    fromName: updated.fromName,
    subject: updated.subject,
    rawText: updated.rawText,
    pdfText: updated.pdfText,
    parsedStatus: updated.parsedStatus,
    saasId: updated.saasId,
    saasName: saas.name,
    billingRecordId: updated.billingRecordId,
    extractedData: parseExtracted(updated.extractedData) ?? null,
    extractionQuality: updated.extractionQuality,
    errorMessage: updated.errorMessage,
  });
});

router.post("/email-imports/:id/retry", async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  try {
    const updated = await processEmailImport(id);
    const saasName = updated.saasId
      ? (
          await db
            .select({ name: saasSubscriptionsTable.name })
            .from(saasSubscriptionsTable)
            .where(eq(saasSubscriptionsTable.id, updated.saasId))
        )[0]?.name ?? null
      : null;

    res.json({
      id: updated.id,
      messageId: updated.messageId,
      receivedAt: updated.receivedAt.toISOString(),
      fromEmail: updated.fromEmail,
      fromName: updated.fromName,
      subject: updated.subject,
      rawText: updated.rawText,
      pdfText: updated.pdfText,
      parsedStatus: updated.parsedStatus,
      saasId: updated.saasId,
      saasName,
      billingRecordId: updated.billingRecordId,
      extractedData: parseExtracted(updated.extractedData) ?? null,
      extractionQuality: updated.extractionQuality,
      errorMessage: updated.errorMessage,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Retry failed";
    logger.error({ err, id }, "Retry email import failed");
    if (message.includes("not found")) {
      res.status(404).json({ error: message });
      return;
    }
    res.status(500).json({ error: message });
  }
});

export default router;

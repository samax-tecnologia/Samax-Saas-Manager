import { eq, sql } from "drizzle-orm";
import {
  db,
  emailImportsTable,
  saasBillingRecordsTable,
  saasSubscriptionsTable,
  type EmailImport,
} from "@workspace/db";
import { extractInvoiceFields, computeExtractionQuality, type ExtractedFields } from "./extractor";
import { notifyImportNeedsReview } from "./notifyImportReview";
import { logger } from "./logger";

export function extractDomainFromEmail(email: string): string | null {
  const match = email.match(/<([^>]+)>/) ?? null;
  const addr = match ? match[1] : email;
  const at = addr.lastIndexOf("@");
  if (at === -1) return null;
  return addr.slice(at + 1).trim().toLowerCase();
}

function normalizeDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Match the sender's email domain against `saas_subscriptions.email_domain`.
 * 1. Exact case-insensitive match on the full domain.
 * 2. Suffix match: stored domain is a suffix of the sender domain
 *    (e.g. stored=`slack.com`, sender=`mail.slack.com`).
 * We deliberately do NOT do the reverse (stored ends with sender) to avoid
 * a stored child domain incorrectly matching its parent's senders.
 */
async function findMatchingSaas(fromEmail: string) {
  const domain = extractDomainFromEmail(fromEmail);
  if (!domain) return null;

  const exact = await db
    .select()
    .from(saasSubscriptionsTable)
    .where(sql`lower(${saasSubscriptionsTable.emailDomain}) = ${domain}`);
  if (exact[0]) return exact[0];

  const candidates = await db
    .select()
    .from(saasSubscriptionsTable)
    .where(sql`${saasSubscriptionsTable.emailDomain} IS NOT NULL`);

  for (const c of candidates) {
    const stored = c.emailDomain?.toLowerCase();
    if (!stored) continue;
    if (domain.endsWith(`.${stored}`)) return c;
  }
  return null;
}

async function fireReviewNotification(updated: EmailImport): Promise<void> {
  if (updated.parsedStatus !== "unmatched" && updated.parsedStatus !== "failed") return;
  // Fire-and-forget: notification failures must never break import processing.
  void notifyImportNeedsReview(updated.id).catch((err) => {
    logger.error({ err, importId: updated.id }, "fireReviewNotification failed");
  });
}

export async function processEmailImport(importId: number): Promise<EmailImport> {
  const updated = await processEmailImportInternal(importId);
  await fireReviewNotification(updated);
  return updated;
}

async function processEmailImportInternal(importId: number): Promise<EmailImport> {
  const [imp] = await db.select().from(emailImportsTable).where(eq(emailImportsTable.id, importId));
  if (!imp) throw new Error(`Email import ${importId} not found`);

  // Run extraction OUTSIDE the transaction (it makes a network call).
  const extraction = await extractInvoiceFields({
    fromEmail: imp.fromEmail,
    subject: imp.subject,
    bodyText: imp.rawText,
    pdfText: imp.pdfText,
  });

  if (!extraction.ok) {
    return await db.transaction(async (tx) => {
      if (imp.billingRecordId) {
        await tx
          .delete(saasBillingRecordsTable)
          .where(eq(saasBillingRecordsTable.id, imp.billingRecordId));
      }
      const [updated] = await tx
        .update(emailImportsTable)
        .set({
          parsedStatus: "failed",
          errorMessage: extraction.error,
          extractedData: null,
          extractionQuality: 0,
          saasId: null,
          billingRecordId: null,
        })
        .where(eq(emailImportsTable.id, importId))
        .returning();
      return updated;
    });
  }

  const fields: ExtractedFields = extraction.data;
  const quality = computeExtractionQuality(fields);
  const matched = await findMatchingSaas(imp.fromEmail);

  if (!matched) {
    return await db.transaction(async (tx) => {
      if (imp.billingRecordId) {
        await tx
          .delete(saasBillingRecordsTable)
          .where(eq(saasBillingRecordsTable.id, imp.billingRecordId));
      }
      const [updated] = await tx
        .update(emailImportsTable)
        .set({
          parsedStatus: "unmatched",
          extractedData: fields,
          extractionQuality: quality,
          errorMessage: null,
          saasId: null,
          billingRecordId: null,
        })
        .where(eq(emailImportsTable.id, importId))
        .returning();
      return updated;
    });
  }

  if (fields.amount == null) {
    return await db.transaction(async (tx) => {
      if (imp.billingRecordId) {
        await tx
          .delete(saasBillingRecordsTable)
          .where(eq(saasBillingRecordsTable.id, imp.billingRecordId));
      }
      const [updated] = await tx
        .update(emailImportsTable)
        .set({
          parsedStatus: "failed",
          extractedData: fields,
          extractionQuality: quality,
          errorMessage: "Vendor matched but no amount could be extracted from the email.",
          saasId: matched.id,
          billingRecordId: null,
        })
        .where(eq(emailImportsTable.id, importId))
        .returning();
      return updated;
    });
  }

  const billingDate = normalizeDate(fields.billingDate) ?? imp.receivedAt.toISOString().slice(0, 10);
  const description =
    fields.description ?? `Fatura via email — ${matched.name}${fields.invoiceNumber ? ` (${fields.invoiceNumber})` : ""}`;

  return await db.transaction(async (tx) => {
    if (imp.billingRecordId) {
      await tx
        .delete(saasBillingRecordsTable)
        .where(eq(saasBillingRecordsTable.id, imp.billingRecordId));
    }
    const [billingRecord] = await tx
      .insert(saasBillingRecordsTable)
      .values({
        saasId: matched.id,
        amount: fields.amount as number,
        billingDate,
        description,
        status: "paid",
        source: "email",
        invoiceNumber: fields.invoiceNumber ?? null,
        periodStart: normalizeDate(fields.periodStart),
        periodEnd: normalizeDate(fields.periodEnd),
      })
      .returning();

    const [updated] = await tx
      .update(emailImportsTable)
      .set({
        parsedStatus: "matched",
        extractedData: fields,
        extractionQuality: quality,
        errorMessage: null,
        saasId: matched.id,
        billingRecordId: billingRecord.id,
      })
      .where(eq(emailImportsTable.id, importId))
      .returning();
    return updated;
  });
}

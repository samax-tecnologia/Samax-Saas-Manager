import { Router, type IRouter } from "express";
import express from "express";
import { eq } from "drizzle-orm";
import { db, emailImportsTable } from "@workspace/db";
import { extractPdfText } from "../lib/pdf";
import { processEmailImport } from "../lib/emailImportProcessor";
import { emailProvider } from "../lib/email";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// Inbound webhook needs the raw body for signature verification, so we attach a
// route-local raw body parser instead of relying on the global express.json().
const rawBodyParser = express.raw({ type: "*/*", limit: "30mb" });

router.post("/inbound/email", rawBodyParser, async (req, res): Promise<void> => {
  // Always respond 200 to the provider to prevent infinite retries on
  // permanent errors (bad signature, parse failure). Failures are surfaced in
  // the JSON body so we can debug from the provider's delivery logs.
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");

  const verified = await emailProvider.verifyAndParseInbound({
    rawBody,
    headers: req.headers,
  });

  if (!verified.ok) {
    logger.warn(
      { ip: req.ip, provider: emailProvider.name, reason: verified.reason },
      "Inbound email rejected",
    );
    res.status(200).json({ accepted: false, reason: verified.reason });
    return;
  }

  try {
    const email = verified.email;

    const existing = await db
      .select({ id: emailImportsTable.id })
      .from(emailImportsTable)
      .where(eq(emailImportsTable.messageId, email.messageId ?? ""));
    if (existing[0]) {
      logger.info(
        { messageId: email.messageId, importId: existing[0].id },
        "Inbound email duplicate; skipping",
      );
      res.status(200).json({ accepted: true, duplicate: true, importId: existing[0].id });
      return;
    }

    const pdfFiles = email.attachments.filter(
      (a) =>
        a.contentType === "application/pdf" ||
        a.filename.toLowerCase().endsWith(".pdf"),
    );

    let pdfText: string | null = null;
    for (const file of pdfFiles) {
      const extracted = await extractPdfText(file.data);
      if (extracted) {
        pdfText = pdfText ? `${pdfText}\n\n${extracted}` : extracted;
      }
    }

    const [created] = await db
      .insert(emailImportsTable)
      .values({
        messageId: email.messageId ?? "",
        fromEmail: email.fromEmail,
        fromName: email.fromName,
        subject: email.subject,
        rawText: email.text,
        pdfText,
        parsedStatus: "pending",
      })
      .returning();

    res.status(200).json({ accepted: true, importId: created.id });

    void processEmailImport(created.id).catch((err) => {
      logger.error({ err, importId: created.id }, "Background email extraction failed");
    });
  } catch (err) {
    logger.error({ err }, "Inbound email handler error");
    res.status(200).json({ accepted: false, reason: "processing error" });
  }
});

export default router;

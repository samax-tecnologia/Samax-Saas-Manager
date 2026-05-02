import { Router, type IRouter, type Request } from "express";
import multer from "multer";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, emailImportsTable } from "@workspace/db";
import { extractPdfText } from "../lib/pdf";
import { processEmailImport } from "../lib/emailImportProcessor";
import { logger } from "../lib/logger";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 10,
    fields: 50,
    parts: 60,
  },
});

const uploadAny = upload.any();

function safeUpload(req: Request, res: import("express").Response): Promise<void> {
  return new Promise((resolve) => {
    uploadAny(req, res, (err) => {
      if (err) {
        logger.warn({ err: err.message }, "Inbound multipart parse failed; ignoring attachments");
      }
      resolve();
    });
  });
}

const router: IRouter = Router();

function extractMessageId(headersBlob: string | undefined, fallback: { from: string; subject: string; bodyLen: number; date: string }): string {
  if (headersBlob) {
    const m = headersBlob.match(/^Message-ID:\s*<([^>]+)>/im) ?? headersBlob.match(/^Message-Id:\s*<([^>]+)>/im);
    if (m && m[1]) return m[1].trim();
  }
  const hash = crypto
    .createHash("sha256")
    .update(`${fallback.from}|${fallback.subject}|${fallback.date}|${fallback.bodyLen}`)
    .digest("hex");
  return `synth-${hash.slice(0, 32)}`;
}

function pickField(req: Request, key: string): string {
  const value = req.body?.[key];
  if (Array.isArray(value)) return String(value[0] ?? "");
  if (value == null) return "";
  return String(value);
}

function parseFromAddress(raw: string): { email: string; name: string | null } {
  const match = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return { email: match[2].trim(), name: match[1].trim() || null };
  }
  return { email: raw.trim(), name: null };
}

router.post("/inbound/email", async (req, res): Promise<void> => {
  // Always respond 200 to SendGrid; encode failures in JSON body so SendGrid
  // does not retry forever on permanent errors (bad token, parse failure).
  await safeUpload(req, res);

  const expected = process.env["SENDGRID_INBOUND_SECRET"];
  const provided = (req.query["token"] ?? req.headers["x-inbound-token"]) as string | undefined;
  if (!expected || !provided || provided !== expected) {
    logger.warn({ ip: req.ip }, "Inbound email rejected: bad token");
    res.status(200).json({ accepted: false, reason: "unauthorized" });
    return;
  }

  try {
    const fromRaw = pickField(req, "from");
    const subject = pickField(req, "subject");
    const text = pickField(req, "text");
    const html = pickField(req, "html");
    const headers = pickField(req, "headers");
    const sendDate = pickField(req, "date") || new Date().toISOString();

    const bodyText = text || html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const { email: fromEmail, name: fromName } = parseFromAddress(fromRaw);

    if (!fromEmail) {
      logger.warn({ body: req.body }, "Inbound email rejected: no from address");
      res.status(200).json({ accepted: false, reason: "missing from address" });
      return;
    }

    const messageId = extractMessageId(headers, {
      from: fromEmail,
      subject,
      bodyLen: bodyText.length,
      date: sendDate,
    });

    const existing = await db
      .select({ id: emailImportsTable.id })
      .from(emailImportsTable)
      .where(eq(emailImportsTable.messageId, messageId));
    if (existing[0]) {
      logger.info({ messageId, importId: existing[0].id }, "Inbound email duplicate; skipping");
      res.status(200).json({ accepted: true, duplicate: true, importId: existing[0].id });
      return;
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const pdfFiles = files.filter(
      (f) => f.mimetype === "application/pdf" || f.originalname.toLowerCase().endsWith(".pdf"),
    );

    let pdfText: string | null = null;
    for (const file of pdfFiles) {
      const extracted = await extractPdfText(file.buffer);
      if (extracted) {
        pdfText = pdfText ? `${pdfText}\n\n${extracted}` : extracted;
      }
    }

    const [created] = await db
      .insert(emailImportsTable)
      .values({
        messageId,
        fromEmail,
        fromName,
        subject,
        rawText: bodyText,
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

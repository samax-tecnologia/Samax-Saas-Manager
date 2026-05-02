import { Resend } from "resend";
import { Webhook, WebhookVerificationError } from "svix";
import crypto from "node:crypto";
import { logger } from "../../logger";
import type {
  EmailProviderAdapter,
  InboundAttachment,
  InboundParseResult,
  InboundRequestInput,
  NormalizedInboundEmail,
  SendEmailParams,
  SendEmailResult,
} from "../types";

function headerString(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(v)) return v[0];
  return v;
}

function parseFromAddress(raw: string): { email: string; name: string | null } {
  const match = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return { email: match[2].trim(), name: match[1].trim() || null };
  }
  return { email: raw.trim(), name: null };
}

function pickHeader(
  headers: unknown,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  if (Array.isArray(headers)) {
    for (const h of headers) {
      if (h && typeof h === "object") {
        const obj = h as Record<string, unknown>;
        const k = String(obj["name"] ?? "").toLowerCase();
        if (k === name.toLowerCase()) {
          const v = obj["value"];
          if (typeof v === "string") return v;
        }
      }
    }
    return undefined;
  }
  if (typeof headers === "object") {
    const rec = headers as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      if (key.toLowerCase() === name.toLowerCase()) {
        const v = rec[key];
        if (typeof v === "string") return v;
      }
    }
  }
  return undefined;
}

function decodeAttachmentContent(raw: unknown): Buffer | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return Buffer.from(raw, "base64");
    } catch {
      return null;
    }
  }
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (obj["type"] === "Buffer" && Array.isArray(obj["data"])) {
      return Buffer.from(obj["data"] as number[]);
    }
  }
  return null;
}

function normalizeAttachments(raw: unknown): InboundAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: InboundAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const filename =
      typeof a["filename"] === "string"
        ? a["filename"]
        : typeof a["name"] === "string"
          ? (a["name"] as string)
          : "attachment";
    const contentType =
      typeof a["content_type"] === "string"
        ? (a["content_type"] as string)
        : typeof a["contentType"] === "string"
          ? (a["contentType"] as string)
          : "application/octet-stream";
    const data = decodeAttachmentContent(a["content"] ?? a["data"]);
    if (data) {
      out.push({ filename, contentType, data });
    }
  }
  return out;
}

function extractInboundEmailData(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  // Resend wraps the event as { type, created_at, data: { ... } }
  if (root["data"] && typeof root["data"] === "object") {
    return root["data"];
  }
  return root;
}

function pickFromAddress(data: Record<string, unknown>): string {
  const from = data["from"];
  if (typeof from === "string") return from;
  if (from && typeof from === "object") {
    const f = from as Record<string, unknown>;
    const email = typeof f["email"] === "string" ? f["email"] : undefined;
    const name = typeof f["name"] === "string" ? f["name"] : undefined;
    if (email && name) return `"${name}" <${email}>`;
    if (email) return email;
  }
  return "";
}

function parseDate(value: unknown): Date {
  if (typeof value === "string") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

const SVIX_HEADER_VARIANTS = [
  ["svix-id", "svix-timestamp", "svix-signature"],
  ["webhook-id", "webhook-timestamp", "webhook-signature"],
] as const;

function buildSvixHeaders(
  headers: Record<string, string | string[] | undefined>,
): Record<string, string> | null {
  for (const [id, ts, sig] of SVIX_HEADER_VARIANTS) {
    const idVal = headerString(headers, id);
    const tsVal = headerString(headers, ts);
    const sigVal = headerString(headers, sig);
    if (idVal && tsVal && sigVal) {
      return {
        "svix-id": idVal,
        "svix-timestamp": tsVal,
        "svix-signature": sigVal,
      };
    }
  }
  return null;
}

class ResendAdapter implements EmailProviderAdapter {
  readonly name = "resend";

  async verifyAndParseInbound(
    input: InboundRequestInput,
  ): Promise<InboundParseResult> {
    const secret = process.env["RESEND_INBOUND_WEBHOOK_SECRET"];
    if (!secret) {
      return { ok: false, reason: "webhook secret not configured" };
    }

    const svixHeaders = buildSvixHeaders(input.headers);
    if (!svixHeaders) {
      return { ok: false, reason: "missing svix signature headers" };
    }

    const rawBodyString = input.rawBody.toString("utf8");

    let payload: unknown;
    try {
      const wh = new Webhook(secret);
      payload = wh.verify(rawBodyString, svixHeaders);
    } catch (err) {
      if (err instanceof WebhookVerificationError) {
        return { ok: false, reason: "invalid signature" };
      }
      logger.warn({ err }, "Unexpected error verifying Resend webhook");
      return { ok: false, reason: "signature verification failed" };
    }

    const data = extractInboundEmailData(payload);
    if (!data || typeof data !== "object") {
      return { ok: false, reason: "missing data in payload" };
    }
    const d = data as Record<string, unknown>;

    const fromRaw = pickFromAddress(d);
    if (!fromRaw) {
      return { ok: false, reason: "missing from address" };
    }
    const { email: fromEmail, name: fromName } = parseFromAddress(fromRaw);
    if (!fromEmail) {
      return { ok: false, reason: "missing from address" };
    }

    const subject = typeof d["subject"] === "string" ? (d["subject"] as string) : "";
    const text = typeof d["text"] === "string" ? (d["text"] as string) : "";
    const html = typeof d["html"] === "string" ? (d["html"] as string) : "";
    const bodyText = text || html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const receivedAt = parseDate(d["created_at"] ?? d["date"]);

    const headerMessageId = pickHeader(d["headers"], "Message-ID");
    const messageId = headerMessageId
      ? headerMessageId.replace(/^<|>$/g, "").trim() || null
      : null;
    const finalMessageId =
      messageId ??
      `synth-${crypto
        .createHash("sha256")
        .update(`${fromEmail}|${subject}|${receivedAt.toISOString()}|${bodyText.length}`)
        .digest("hex")
        .slice(0, 32)}`;

    const attachments = normalizeAttachments(d["attachments"]);

    const email: NormalizedInboundEmail = {
      messageId: finalMessageId,
      fromEmail,
      fromName,
      subject,
      text: bodyText,
      html,
      receivedAt,
      attachments,
    };

    return { ok: true, email };
  }

  async sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
    const apiKey = process.env["RESEND_API_KEY"];
    if (!apiKey) {
      throw new Error("RESEND_API_KEY is not configured");
    }
    const from =
      params.from ??
      process.env["RESEND_FROM_ADDRESS"] ??
      "Samax <notifications@samax.io>";

    const client = new Resend(apiKey);
    // Resend's SDK types require exactly one of html / text / react / template
    // to be present, so we build the payload conditionally rather than passing
    // `undefined` fields (which the union resolves to the `template` branch).
    if (!params.html && !params.text) {
      throw new Error("sendEmail requires at least one of `html` or `text`");
    }
    const payload = {
      from,
      to: Array.isArray(params.to) ? params.to : [params.to],
      subject: params.subject,
      ...(params.html ? { html: params.html } : {}),
      ...(params.text ? { text: params.text } : {}),
      ...(params.replyTo ? { replyTo: params.replyTo } : {}),
    };
    const { data, error } = await client.emails.send(
      payload as Parameters<typeof client.emails.send>[0],
    );
    if (error) {
      throw new Error(`Resend send failed: ${error.message}`);
    }
    if (!data?.id) {
      throw new Error("Resend send returned no id");
    }
    return { id: data.id };
  }
}

export const resendAdapter: EmailProviderAdapter = new ResendAdapter();

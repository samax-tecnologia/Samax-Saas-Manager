import { openrouter } from "@workspace/integrations-openrouter-ai";
import { z } from "zod/v4";

const EXTRACTION_MODEL = "deepseek/deepseek-chat-v3.1";

/**
 * Compute an extraction-quality score: number of "core" invoice fields that
 * the LLM was able to fill in. Range 0-3, where 3 means a fully usable
 * invoice (we have a value, a date, and a vendor invoice number).
 *
 * Core fields:
 *   - amount         (the only field strictly required to create a billing record)
 *   - billingDate    (so the billing record can be placed on the correct month)
 *   - invoiceNumber  (so duplicates can be detected against the vendor's own id)
 */
export function computeExtractionQuality(fields: ExtractedFields | null | undefined): number {
  if (!fields) return 0;
  let score = 0;
  if (fields.amount != null && Number.isFinite(fields.amount)) score += 1;
  if (typeof fields.billingDate === "string" && fields.billingDate.trim().length > 0) score += 1;
  if (typeof fields.invoiceNumber === "string" && fields.invoiceNumber.trim().length > 0) score += 1;
  return score;
}

export const ExtractedFieldsSchema = z.object({
  vendor: z.string().nullable().optional(),
  amount: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  billingDate: z.string().nullable().optional(),
  periodStart: z.string().nullable().optional(),
  periodEnd: z.string().nullable().optional(),
  invoiceNumber: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
});

export type ExtractedFields = z.infer<typeof ExtractedFieldsSchema>;

const SYSTEM_PROMPT = `You are an invoice extraction assistant. You will receive the body of an email (and optionally extracted text from an attached PDF invoice) sent by a SaaS vendor to a customer's billing inbox.

Extract the following structured fields and return STRICT JSON. If a field is not present, use null. Never invent values.

Fields:
- vendor: the human-readable name of the SaaS vendor (e.g. "HubSpot", "Slack", "OpenAI"). Not the customer's name.
- amount: numeric total amount charged on this invoice (no currency symbol, decimal point as separator). e.g. 1840.50
- currency: ISO 4217 currency code (e.g. "USD", "BRL", "EUR")
- billingDate: ISO 8601 date the invoice was issued or charged (YYYY-MM-DD)
- periodStart: ISO 8601 start of the billing period covered (YYYY-MM-DD), or null
- periodEnd: ISO 8601 end of the billing period covered (YYYY-MM-DD), or null
- invoiceNumber: the vendor's invoice / receipt number as a string, or null
- description: a short human readable description like "Marketing Hub Professional - October 2024", or null

Respond with ONLY a single JSON object. No markdown, no commentary.`;

export interface ExtractionResult {
  ok: true;
  data: ExtractedFields;
  rawResponse: string;
}

export interface ExtractionFailure {
  ok: false;
  error: string;
  rawResponse?: string;
}

export async function extractInvoiceFields(input: {
  fromEmail: string;
  subject: string;
  bodyText: string;
  pdfText?: string | null;
}): Promise<ExtractionResult | ExtractionFailure> {
  const userContent = buildUserPrompt(input);

  let rawResponse = "";
  try {
    const completion = await openrouter.chat.completions.create({
      model: EXTRACTION_MODEL,
      max_tokens: 8192,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    });

    rawResponse = completion.choices[0]?.message?.content?.trim() ?? "";
    if (!rawResponse) {
      return { ok: false, error: "Empty response from model" };
    }

    const parsed = parseAndValidate(rawResponse);
    if (parsed.ok) {
      return { ok: true, data: parsed.data, rawResponse };
    }

    const retryCompletion = await openrouter.chat.completions.create({
      model: EXTRACTION_MODEL,
      max_tokens: 8192,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
        { role: "assistant", content: rawResponse },
        {
          role: "user",
          content:
            "Your previous response did not match the required JSON schema. Respond again with ONLY a valid JSON object containing the keys vendor, amount, currency, billingDate, periodStart, periodEnd, invoiceNumber, description. Use null for missing fields.",
        },
      ],
    });
    rawResponse = retryCompletion.choices[0]?.message?.content?.trim() ?? rawResponse;

    const retryParsed = parseAndValidate(rawResponse);
    if (retryParsed.ok) {
      return { ok: true, data: retryParsed.data, rawResponse };
    }

    return { ok: false, error: retryParsed.error, rawResponse };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `LLM call failed: ${message}`, rawResponse };
  }
}

function buildUserPrompt(input: {
  fromEmail: string;
  subject: string;
  bodyText: string;
  pdfText?: string | null;
}): string {
  const lines: string[] = [];
  lines.push(`From: ${input.fromEmail}`);
  lines.push(`Subject: ${input.subject}`);
  lines.push("---EMAIL BODY---");
  lines.push(truncate(input.bodyText, 12_000));
  if (input.pdfText) {
    lines.push("---PDF ATTACHMENT TEXT---");
    lines.push(truncate(input.pdfText, 12_000));
  }
  return lines.join("\n");
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + "\n…[truncated]";
}

function parseAndValidate(raw: string): { ok: true; data: ExtractedFields } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return { ok: false, error: "Response was not JSON" };
    try {
      json = JSON.parse(match[0]);
    } catch {
      return { ok: false, error: "Response was not JSON" };
    }
  }

  const result = ExtractedFieldsSchema.safeParse(json);
  if (!result.success) {
    return { ok: false, error: `Schema validation failed: ${result.error.message}` };
  }
  return { ok: true, data: result.data };
}

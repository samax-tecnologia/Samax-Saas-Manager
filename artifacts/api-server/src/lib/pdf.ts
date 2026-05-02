import { createRequire } from "node:module";
import { openrouter } from "@workspace/integrations-openrouter-ai";

const requireCjs = createRequire(import.meta.url);

/**
 * Vision-capable model used to OCR scanned invoice attachments (PNG/JPG/WEBP).
 * Gemini 2.5 Flash is cheap, fast, and reliable for invoice transcription.
 */
const VISION_MODEL = "google/gemini-2.5-flash";

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

export function isSupportedImageMime(mimeType: string | undefined | null): boolean {
  if (!mimeType) return false;
  return SUPPORTED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase());
}

export function isSupportedImageFilename(name: string | undefined | null): boolean {
  if (!name) return false;
  return /\.(png|jpe?g|webp|gif)$/i.test(name);
}

/**
 * Convert a Node `Buffer` (which is typically a view into a pooled
 * `ArrayBuffer` shared with other allocations) into a standalone
 * `Uint8Array` whose underlying `ArrayBuffer` is exactly the file payload.
 *
 * This is required because `pdf-parse`'s bundled pdf.js has a bug in
 * `Stream.makeSubStream` — it does `new Stream(this.bytes.buffer, …)` which
 * silently drops `byteOffset`/`length` info. When a pooled `Buffer` is
 * passed in, the sub-stream then reads from byte 0 of the *whole pool*
 * instead of the start of our PDF, which surfaces as the misleading
 * "bad XRef entry" error on perfectly valid PDFs.
 */
function toUnpooledUint8(buffer: Buffer | Uint8Array): Uint8Array {
  const out = new Uint8Array(buffer.byteLength);
  out.set(buffer);
  return out;
}

export async function extractPdfText(buffer: Buffer): Promise<string | null> {
  try {
    const pdfParseMod = requireCjs("pdf-parse");
    const pdfParse: (b: Uint8Array) => Promise<{ text: string }> =
      typeof pdfParseMod === "function" ? pdfParseMod : pdfParseMod.default;
    const result = await pdfParse(toUnpooledUint8(buffer));
    return result.text?.trim() || null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`pdf extraction failed: ${message}`);
    return null;
  }
}

const IMAGE_OCR_PROMPT = `You are an OCR engine for a SaaS billing inbox.
The user has forwarded a SCANNED invoice as an image (PNG/JPG/WEBP).
Transcribe ALL visible text in reading order, preserving line breaks.
Include amounts, currency symbols, dates, invoice numbers, vendor name, billing
period, and any line items. Do NOT summarize, paraphrase, translate, or add
commentary. Output the raw transcribed text only.`;

/**
 * Run a scanned invoice image through a vision LLM to obtain plain text that
 * the downstream JSON-extractor can parse, the same way it parses pdf-parse
 * output. Returns null on any error so intake never crashes on a bad image.
 */
export async function extractImageText(
  buffer: Buffer,
  mimeType: string,
): Promise<string | null> {
  try {
    if (!isSupportedImageMime(mimeType)) {
      return null;
    }
    const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
    const completion = await openrouter.chat.completions.create({
      model: VISION_MODEL,
      max_tokens: 8192,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: IMAGE_OCR_PROMPT },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    });
    const text = completion.choices[0]?.message?.content?.trim();
    return text && text.length > 0 ? text : null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`image OCR failed: ${message}`);
    return null;
  }
}

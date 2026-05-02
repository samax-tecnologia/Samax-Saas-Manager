import { createRequire } from "node:module";

const requireCjs = createRequire(import.meta.url);

export async function extractPdfText(buffer: Buffer): Promise<string | null> {
  try {
    const pdfParseMod = requireCjs("pdf-parse");
    const pdfParse: (b: Buffer) => Promise<{ text: string }> =
      typeof pdfParseMod === "function" ? pdfParseMod : pdfParseMod.default;
    const result = await pdfParse(buffer);
    return result.text?.trim() || null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`pdf extraction failed: ${message}`);
    return null;
  }
}

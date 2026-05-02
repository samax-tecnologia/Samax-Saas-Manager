import { describe, it, expect, beforeAll } from "vitest";
import { extractPdfText } from "../pdf";
import {
  loadFixturePdf,
  AWS_FIXTURE,
  MICROSOFT_FIXTURE,
  ADOBE_FIXTURE,
  type InvoiceFixtureMeta,
} from "./fixtures/invoiceFixtures";

interface RenderedFixture {
  meta: InvoiceFixtureMeta;
  text: string;
}

let aws: RenderedFixture;
let msft: RenderedFixture;
let adobe: RenderedFixture;

async function load(meta: InvoiceFixtureMeta): Promise<RenderedFixture> {
  const buffer = loadFixturePdf(meta);
  expect(buffer.length).toBeGreaterThan(500);
  expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");

  const text = await extractPdfText(buffer);
  expect(text, "extractPdfText should return non-null text").not.toBeNull();
  return { meta, text: text as string };
}

beforeAll(async () => {
  aws = await load(AWS_FIXTURE);
  msft = await load(MICROSOFT_FIXTURE);
  adobe = await load(ADOBE_FIXTURE);
});

describe("extractPdfText — real-format vendor invoice PDFs", () => {
  it.each<[string, () => RenderedFixture]>([
    ["AWS", () => aws],
    ["Microsoft", () => msft],
    ["Adobe", () => adobe],
  ])(
    "extracts the vendor, invoice number, total and date for %s",
    (_name, get) => {
      const { meta, text } = get();
      // Vendor token (first word) — robust to pdfkit kerning between letters
      // depending on the chosen font.
      expect(text).toContain(meta.vendorToken);

      // The three "core" fields the extraction-quality metric tracks.
      expect(text).toContain(meta.invoiceNumber);
      expect(text).toContain(meta.total);
      expect(text).toContain(meta.invoiceDate);
    },
  );

  it("preserves currency and at least one line-item description for AWS", () => {
    expect(aws.text).toContain("USD");
    expect(aws.text).toContain("Amazon EC2");
  });

  it("preserves the billing period for Microsoft", () => {
    expect(msft.text).toContain("2026-04-01");
    expect(msft.text).toContain("2026-04-30");
  });

  it("preserves Adobe's seat count line", () => {
    expect(adobe.text).toContain("Creative Cloud");
    expect(adobe.text).toContain("6 licenses");
  });
});

describe("extractPdfText — failure handling", () => {
  it("returns null for a clearly non-PDF buffer instead of throwing", async () => {
    const text = await extractPdfText(Buffer.from("definitely not a pdf"));
    expect(text).toBeNull();
  });
});

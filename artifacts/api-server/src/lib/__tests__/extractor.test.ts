import { describe, it, expect } from "vitest";
import { computeExtractionQuality, type ExtractedFields } from "../extractor";

describe("computeExtractionQuality", () => {
  it("returns 0 for null/undefined", () => {
    expect(computeExtractionQuality(null)).toBe(0);
    expect(computeExtractionQuality(undefined)).toBe(0);
  });

  it("returns 0 for an empty object", () => {
    expect(computeExtractionQuality({})).toBe(0);
  });

  it("returns 1 when only amount is filled", () => {
    expect(computeExtractionQuality({ amount: 12.5 })).toBe(1);
  });

  it("returns 1 when only billingDate is filled", () => {
    expect(computeExtractionQuality({ billingDate: "2026-04-30" })).toBe(1);
  });

  it("returns 1 when only invoiceNumber is filled", () => {
    expect(computeExtractionQuality({ invoiceNumber: "INV-1" })).toBe(1);
  });

  it("returns 2 for two of three core fields", () => {
    expect(
      computeExtractionQuality({ amount: 99, billingDate: "2026-04-30" }),
    ).toBe(2);
  });

  it("returns 3 for all three core fields", () => {
    const full: ExtractedFields = {
      amount: 1842.17,
      billingDate: "2026-04-30",
      invoiceNumber: "AWS-INV-2026-0042",
      vendor: "Amazon Web Services, Inc.",
      currency: "USD",
    };
    expect(computeExtractionQuality(full)).toBe(3);
  });

  it("ignores non-finite amounts (NaN/Infinity)", () => {
    expect(computeExtractionQuality({ amount: NaN })).toBe(0);
    expect(computeExtractionQuality({ amount: Infinity })).toBe(0);
  });

  it("ignores blank-string dates and invoice numbers", () => {
    expect(
      computeExtractionQuality({ billingDate: "   ", invoiceNumber: "" }),
    ).toBe(0);
  });

  it("does not count vendor/currency/description toward quality", () => {
    expect(
      computeExtractionQuality({
        vendor: "AWS",
        currency: "USD",
        description: "Hosting",
      }),
    ).toBe(0);
  });
});

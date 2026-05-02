import { describe, it, expect } from "vitest";
import { decideNotification, renderNotificationEmail } from "../notifyImportReview";
import type { EmailImport } from "@workspace/db";

describe("decideNotification", () => {
  const base = {
    globalNotifyEmail: "ops@example.com",
    notifyOnUnmatched: true,
    notifyOnFailed: true,
    saas: null,
  };

  it("skips notification when status is matched/pending", () => {
    expect(decideNotification({ ...base, status: "matched" }).shouldNotify).toBe(false);
    expect(decideNotification({ ...base, status: "pending" }).shouldNotify).toBe(false);
  });

  it("uses the global recipient when no SaaS override", () => {
    const d = decideNotification({ ...base, status: "unmatched" });
    expect(d.shouldNotify).toBe(true);
    expect(d.recipient).toBe("ops@example.com");
  });

  it("respects the global toggle for unmatched", () => {
    const d = decideNotification({
      ...base,
      status: "unmatched",
      notifyOnUnmatched: false,
    });
    expect(d.shouldNotify).toBe(false);
  });

  it("respects the global toggle for failed", () => {
    const d = decideNotification({
      ...base,
      status: "failed",
      notifyOnFailed: false,
    });
    expect(d.shouldNotify).toBe(false);
  });

  it("skips when no recipient is configured anywhere", () => {
    const d = decideNotification({
      ...base,
      status: "failed",
      globalNotifyEmail: null,
    });
    expect(d.shouldNotify).toBe(false);
    expect(d.reason).toMatch(/recipient/);
  });

  it("uses per-SaaS override when present", () => {
    const d = decideNotification({
      ...base,
      status: "failed",
      saas: { notifyEmailOverride: "billing@vendor.io", notificationsEnabled: true },
    });
    expect(d.shouldNotify).toBe(true);
    expect(d.recipient).toBe("billing@vendor.io");
  });

  it("silences a SaaS that has notifications disabled even if global is on", () => {
    const d = decideNotification({
      ...base,
      status: "failed",
      saas: { notifyEmailOverride: null, notificationsEnabled: false },
    });
    expect(d.shouldNotify).toBe(false);
    expect(d.reason).toMatch(/opted out/);
  });

  it("falls back to the global recipient when override is empty string", () => {
    const d = decideNotification({
      ...base,
      status: "unmatched",
      saas: { notifyEmailOverride: "  ", notificationsEnabled: true },
    });
    expect(d.shouldNotify).toBe(true);
    expect(d.recipient).toBe("ops@example.com");
  });
});

describe("renderNotificationEmail", () => {
  const baseImp: EmailImport = {
    id: 42,
    messageId: "abc",
    receivedAt: new Date("2026-05-01T12:00:00Z"),
    fromEmail: "billing@aws.com",
    fromName: "AWS Billing",
    subject: "Your AWS invoice",
    rawText: "...",
    pdfText: null,
    parsedStatus: "unmatched",
    saasId: null,
    billingRecordId: null,
    extractedData: { vendor: "AWS", amount: 1234.56, currency: "USD" },
    extractionQuality: 1,
    errorMessage: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it("includes the focus URL and key context in the email body", () => {
    const out = renderNotificationEmail({
      imp: baseImp,
      saasName: null,
      focusUrl: "https://samax.example.com/importacoes?focus=42",
    });
    expect(out.subject).toContain("AWS");
    expect(out.text).toContain("https://samax.example.com/importacoes?focus=42");
    expect(out.html).toContain("https://samax.example.com/importacoes?focus=42");
    expect(out.text).toContain("billing@aws.com");
  });

  it("escapes HTML in user-controlled fields", () => {
    const evil: EmailImport = {
      ...baseImp,
      subject: "<script>alert(1)</script>",
      fromEmail: "x@y.com",
      fromName: null,
      errorMessage: "<img src=x>",
    };
    const out = renderNotificationEmail({
      imp: evil,
      saasName: null,
      focusUrl: "https://x.test/importacoes?focus=42",
    });
    expect(out.html).not.toContain("<script>alert");
    expect(out.html).toContain("&lt;script&gt;");
    expect(out.html).toContain("&lt;img src=x&gt;");
  });

  it("uses 'failed' phrasing for failed imports", () => {
    const out = renderNotificationEmail({
      imp: { ...baseImp, parsedStatus: "failed", errorMessage: "no amount" },
      saasName: "AWS",
      focusUrl: "https://x.test/importacoes?focus=42",
    });
    expect(out.subject).toContain("revisão");
    expect(out.text).toContain("AWS");
  });
});

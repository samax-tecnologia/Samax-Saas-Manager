import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the openrouter client BEFORE importing the module under test so the
// real client (which throws if AI_INTEGRATIONS_OPENROUTER_BASE_URL is missing
// in CI) is never constructed. We capture the spy for assertions.
// The factory passed to vi.mock is hoisted to the top of the file by vitest,
// so we use vi.hoisted() to also lift the spy declaration up there — without
// this we'd get "Cannot access 'createCompletion' before initialization".
const { createCompletion } = vi.hoisted(() => ({
  createCompletion: vi.fn(),
}));
vi.mock("@workspace/integrations-openrouter-ai", () => ({
  openrouter: {
    chat: {
      completions: {
        create: createCompletion,
      },
    },
  },
}));

import {
  extractImageText,
  isSupportedImageMime,
  isSupportedImageFilename,
} from "../pdf";

beforeEach(() => {
  createCompletion.mockReset();
});

describe("isSupportedImageMime / isSupportedImageFilename", () => {
  it("accepts the common scanned-invoice image types", () => {
    expect(isSupportedImageMime("image/png")).toBe(true);
    expect(isSupportedImageMime("image/jpeg")).toBe(true);
    expect(isSupportedImageMime("image/jpg")).toBe(true);
    expect(isSupportedImageMime("image/webp")).toBe(true);
  });

  it("is case-insensitive on the mime type", () => {
    expect(isSupportedImageMime("IMAGE/PNG")).toBe(true);
  });

  it("rejects pdf and unrelated mime types", () => {
    expect(isSupportedImageMime("application/pdf")).toBe(false);
    expect(isSupportedImageMime("text/plain")).toBe(false);
    expect(isSupportedImageMime(undefined)).toBe(false);
    expect(isSupportedImageMime(null)).toBe(false);
  });

  it("falls back to filename detection when mime is missing", () => {
    expect(isSupportedImageFilename("invoice-scan.PNG")).toBe(true);
    expect(isSupportedImageFilename("invoice.jpeg")).toBe(true);
    expect(isSupportedImageFilename("invoice.pdf")).toBe(false);
  });
});

describe("extractImageText", () => {
  it("sends the image as a data URL to a vision-capable model and returns the text", async () => {
    createCompletion.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content:
              "Adobe Inc.\nInvoice ADO-2026-447298\nTotal USD 359.88\nDate 2026-04-22",
          },
        },
      ],
    });

    const fakeImage = Buffer.from("fake-png-bytes");
    const text = await extractImageText(fakeImage, "image/png");

    expect(text).toContain("Adobe Inc.");
    expect(text).toContain("ADO-2026-447298");

    expect(createCompletion).toHaveBeenCalledTimes(1);
    const call = createCompletion.mock.calls[0][0];
    // Vision call must use a multi-modal message containing image_url.
    const userMessage = call.messages[0];
    expect(userMessage.role).toBe("user");
    expect(Array.isArray(userMessage.content)).toBe(true);
    const imagePart = userMessage.content.find(
      (p: { type: string }) => p.type === "image_url",
    );
    expect(imagePart).toBeDefined();
    expect(imagePart.image_url.url).toMatch(/^data:image\/png;base64,/);
    expect(imagePart.image_url.url).toContain(fakeImage.toString("base64"));
  });

  it("returns null (without throwing) when the LLM call fails", async () => {
    createCompletion.mockRejectedValueOnce(new Error("rate limited"));
    const text = await extractImageText(Buffer.from("x"), "image/png");
    expect(text).toBeNull();
  });

  it("returns null (without calling the LLM) for unsupported mime types", async () => {
    const text = await extractImageText(Buffer.from("x"), "application/pdf");
    expect(text).toBeNull();
    expect(createCompletion).not.toHaveBeenCalled();
  });

  it("returns null when the model produces an empty response", async () => {
    createCompletion.mockResolvedValueOnce({
      choices: [{ message: { content: "   " } }],
    });
    const text = await extractImageText(Buffer.from("x"), "image/jpeg");
    expect(text).toBeNull();
  });
});

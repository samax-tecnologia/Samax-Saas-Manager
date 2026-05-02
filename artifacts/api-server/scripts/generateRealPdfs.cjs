"use strict";

/**
 * One-shot fixture generator: writes three real-format PDF invoices for the
 * api-server test suite using `pdfkit`. The output binaries are committed to
 * `src/lib/__tests__/fixtures/pdfs/` so tests do not need to regenerate at
 * runtime — they exercise `extractPdfText` against bytes produced by a
 * real-world PDF library (FlateDecode streams, real font dictionaries, real
 * xref structure), not hand-crafted bytes.
 *
 * Re-run with: `node scripts/generateRealPdfs.cjs` (only when intentionally
 * refreshing fixtures).
 */

const PDFDocument = require("pdfkit");
const pdfParse = require("pdf-parse");
const fs = require("node:fs");
const path = require("node:path");

function toUnpooledUint8(buf) {
  const out = new Uint8Array(buf.byteLength);
  out.set(buf);
  return out;
}

function makePdf(builder) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 50 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    builder(doc);
    doc.end();
  });
}

function buildAws(doc) {
  doc.fontSize(20).text("Amazon Web Services, Inc.");
  doc.fontSize(10).text("410 Terry Avenue North, Seattle, WA 98109-5210, USA");
  doc.moveDown();
  doc.fontSize(14).text("Invoice / Tax Receipt");
  doc.moveDown();
  doc.fontSize(11);
  doc.text("Invoice Number: AWS-INV-2026-0042");
  doc.text("Invoice Date: 2026-04-30");
  doc.text("Billing Period: 2026-04-01 to 2026-04-30");
  doc.text("Account ID: 123456789012");
  doc.text("Bill To: billing@samax.example.com");
  doc.moveDown();
  doc.fontSize(12).text("Charges by Service");
  doc.fontSize(11);
  doc.text("Amazon EC2 - On Demand instances (us-east-1)    USD 742.55");
  doc.text("Amazon S3 - Storage and requests                USD 184.20");
  doc.text("Amazon RDS - PostgreSQL db.m6g.large            USD 612.40");
  doc.text("AWS Data Transfer - Out To Internet             USD 303.02");
  doc.moveDown();
  doc.text("Subtotal: USD 1842.17");
  doc.text("Tax:      USD 0.00");
  doc.fontSize(14).text("Total: USD 1842.17");
  doc.moveDown();
  doc.fontSize(9).text("Payment terms: due upon receipt. Charged automatically to card on file.");
}

function buildMicrosoft(doc) {
  doc.fontSize(20).text("Microsoft Corporation");
  doc.fontSize(10).text("One Microsoft Way, Redmond, WA 98052-6399, USA");
  doc.moveDown();
  doc.fontSize(14).text("Microsoft Azure - Invoice");
  doc.moveDown();
  doc.fontSize(11);
  doc.text("Invoice Number: MSFT-G123456789");
  doc.text("Invoice Date: 2026-04-15");
  doc.text("Billing Period: 2026-04-01 to 2026-04-30");
  doc.text("Bill To: billing@samax.example.com");
  doc.moveDown();
  doc.fontSize(12).text("Service Charges");
  doc.fontSize(11);
  doc.text("Microsoft 365 Business Premium - 25 seats    USD 550.00");
  doc.text("Azure - Virtual Machines (East US)           USD 287.50");
  doc.text("Azure - Blob Storage (Hot tier)              USD 150.00");
  doc.moveDown();
  doc.text("Subtotal: USD 987.50");
  doc.text("Tax:      USD 0.00");
  doc.fontSize(14).text("Amount due: USD 987.50");
  doc.moveDown();
  doc.fontSize(9).text("Pay by ACH or wire to Microsoft Corporation.");
}

function buildAdobe(doc) {
  doc.fontSize(20).text("Adobe Inc.");
  doc.fontSize(10).text("345 Park Avenue, San Jose, CA 95110-2704, USA");
  doc.moveDown();
  doc.fontSize(14).text("Adobe Creative Cloud - Receipt");
  doc.moveDown();
  doc.fontSize(11);
  doc.text("Invoice Number: ADO-2026-447298");
  doc.text("Invoice Date: 2026-04-22");
  doc.text("Billing Period: 2026-04-22 to 2026-05-21");
  doc.text("Order Number: AD0098712341");
  doc.text("Bill To: billing@samax.example.com");
  doc.moveDown();
  doc.fontSize(12).text("Items");
  doc.fontSize(11);
  doc.text("Creative Cloud All Apps for Teams - 6 licenses    USD 359.88");
  doc.moveDown();
  doc.text("Subtotal: USD 359.88");
  doc.text("Tax:      USD 0.00");
  doc.fontSize(14).text("Total charged: USD 359.88");
  doc.moveDown();
  doc.fontSize(9).text("Subscription auto-renews on 2026-05-22.");
}

async function main() {
  const outDir = path.resolve(
    __dirname,
    "..",
    "src",
    "lib",
    "__tests__",
    "fixtures",
    "pdfs"
  );
  fs.mkdirSync(outDir, { recursive: true });

  const fixtures = [
    { name: "aws-invoice.pdf", build: buildAws },
    { name: "microsoft-azure-invoice.pdf", build: buildMicrosoft },
    { name: "adobe-creative-cloud-invoice.pdf", build: buildAdobe },
  ];

  for (const fx of fixtures) {
    const buf = await makePdf(fx.build);
    const parsed = await pdfParse(toUnpooledUint8(buf));
    const outPath = path.join(outDir, fx.name);
    fs.writeFileSync(outPath, buf);
    console.log(
      `wrote ${fx.name} bytes=${buf.length} pages=${parsed.numpages} textLen=${parsed.text.length}`
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

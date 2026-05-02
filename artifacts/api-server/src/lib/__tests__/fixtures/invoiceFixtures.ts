import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Metadata + on-disk binary loader for the real-format vendor invoice PDFs
 * used by the api-server test suite.
 *
 * The PDF binaries themselves live in `./pdfs/*.pdf` and are produced by
 * `scripts/generateRealPdfs.cjs` using `pdfkit` — i.e. they are real-world
 * PDF files (FlateDecode streams, real font dictionaries, real xref table)
 * rather than hand-crafted bytes. Tests read them straight from disk so they
 * exercise `extractPdfText` against bytes a real generator emitted.
 */

export interface InvoiceFixtureMeta {
  /** Vendor display name as it appears in the PDF body. */
  vendor: string;
  /** Token tests assert on (handles pdfkit kerning quirks vs. full vendor). */
  vendorToken: string;
  /** File name under `./pdfs/`. */
  fileName: string;
  invoiceNumber: string;
  invoiceDate: string;
  /** Stringified total as it appears in the PDF (including currency context). */
  total: string;
  currency: string;
  periodStart?: string;
  periodEnd?: string;
}

const HERE = dirname(fileURLToPath(import.meta.url));
const PDF_DIR = resolve(HERE, "pdfs");

export function loadFixturePdf(meta: InvoiceFixtureMeta): Buffer {
  return readFileSync(resolve(PDF_DIR, meta.fileName));
}

export const AWS_FIXTURE: InvoiceFixtureMeta = {
  vendor: "Amazon Web Services, Inc.",
  vendorToken: "Amazon",
  fileName: "aws-invoice.pdf",
  invoiceNumber: "AWS-INV-2026-0042",
  invoiceDate: "2026-04-30",
  total: "1842.17",
  currency: "USD",
  periodStart: "2026-04-01",
  periodEnd: "2026-04-30",
};

export const MICROSOFT_FIXTURE: InvoiceFixtureMeta = {
  vendor: "Microsoft Corporation",
  vendorToken: "Microsoft",
  fileName: "microsoft-azure-invoice.pdf",
  invoiceNumber: "MSFT-G123456789",
  invoiceDate: "2026-04-15",
  total: "987.50",
  currency: "USD",
  periodStart: "2026-04-01",
  periodEnd: "2026-04-30",
};

export const ADOBE_FIXTURE: InvoiceFixtureMeta = {
  vendor: "Adobe Inc.",
  vendorToken: "Adobe",
  fileName: "adobe-creative-cloud-invoice.pdf",
  invoiceNumber: "ADO-2026-447298",
  invoiceDate: "2026-04-22",
  total: "359.88",
  currency: "USD",
  periodStart: "2026-04-22",
  periodEnd: "2026-05-21",
};

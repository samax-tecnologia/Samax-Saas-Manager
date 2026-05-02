import { eq } from "drizzle-orm";
import {
  db,
  emailImportsTable,
  notificationSettingsTable,
  saasSubscriptionsTable,
  type EmailImport,
} from "@workspace/db";
import { sendEmail } from "./email";
import { logger } from "./logger";
import { ExtractedFieldsSchema } from "./extractor";

const STATUS_LABEL: Record<string, string> = {
  unmatched: "não vinculada",
  failed: "falhou na extração",
};

export interface NotificationDecision {
  shouldNotify: boolean;
  recipient: string | null;
  reason?: string;
}

/**
 * Resolve which email address should receive the notification for a given
 * import, applying per-SaaS overrides on top of the global setting and
 * honoring the per-status global toggles.
 *
 * Exported (without DB I/O) for unit testing.
 */
export function decideNotification(input: {
  status: string;
  globalNotifyEmail: string | null;
  notifyOnUnmatched: boolean;
  notifyOnFailed: boolean;
  saas: {
    notifyEmailOverride: string | null;
    notificationsEnabled: boolean;
  } | null;
}): NotificationDecision {
  const { status, globalNotifyEmail, notifyOnUnmatched, notifyOnFailed, saas } = input;

  if (status !== "unmatched" && status !== "failed") {
    return { shouldNotify: false, recipient: null, reason: "status not reviewable" };
  }
  if (status === "unmatched" && !notifyOnUnmatched) {
    return { shouldNotify: false, recipient: null, reason: "unmatched notifications disabled" };
  }
  if (status === "failed" && !notifyOnFailed) {
    return { shouldNotify: false, recipient: null, reason: "failed notifications disabled" };
  }
  if (saas && !saas.notificationsEnabled) {
    return { shouldNotify: false, recipient: null, reason: "saas opted out" };
  }

  const recipient =
    (saas?.notifyEmailOverride && saas.notifyEmailOverride.trim()) ||
    (globalNotifyEmail && globalNotifyEmail.trim()) ||
    null;

  if (!recipient) {
    return { shouldNotify: false, recipient: null, reason: "no recipient configured" };
  }

  return { shouldNotify: true, recipient };
}

async function loadSettings() {
  const [row] = await db
    .select()
    .from(notificationSettingsTable)
    .where(eq(notificationSettingsTable.id, 1));
  return row ?? null;
}

function buildFocusUrl(baseUrl: string | null | undefined, importId: number): string {
  // Fall back to a relative path so the email at least includes a clickable
  // breadcrumb the user can open after logging in to the app.
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!base) return `/importacoes?focus=${importId}`;
  return `${base}/importacoes?focus=${importId}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatAmount(amount: number | null | undefined, currency: string | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  const cur = (currency ?? "BRL").toUpperCase();
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: cur }).format(amount);
  } catch {
    return `${cur} ${amount.toFixed(2)}`;
  }
}

interface RenderInput {
  imp: EmailImport;
  saasName: string | null;
  focusUrl: string;
}

export function renderNotificationEmail({ imp, saasName, focusUrl }: RenderInput): {
  subject: string;
  text: string;
  html: string;
} {
  const statusLabel = STATUS_LABEL[imp.parsedStatus] ?? imp.parsedStatus;
  const parsed = ExtractedFieldsSchema.safeParse(imp.extractedData);
  const fields = parsed.success ? parsed.data : null;
  const vendorLabel = fields?.vendor ?? imp.fromName ?? imp.fromEmail;
  const amountLabel = formatAmount(fields?.amount ?? null, fields?.currency ?? null);

  const subject =
    imp.parsedStatus === "unmatched"
      ? `[Samax] Fatura sem vínculo: ${vendorLabel}`
      : `[Samax] Fatura precisa de revisão: ${vendorLabel}`;

  const lines = [
    `Uma fatura recebida por email ${statusLabel} e precisa de revisão manual.`,
    ``,
    `Remetente: ${imp.fromName ? `${imp.fromName} <${imp.fromEmail}>` : imp.fromEmail}`,
    `Assunto: ${imp.subject || "(sem assunto)"}`,
    saasName ? `SaaS vinculado: ${saasName}` : `SaaS vinculado: (não identificado)`,
    `Valor extraído: ${amountLabel}`,
    imp.errorMessage ? `Erro: ${imp.errorMessage}` : null,
    ``,
    `Abra para revisar: ${focusUrl}`,
  ].filter((l): l is string => l !== null);
  const text = lines.join("\n");

  const html = `
<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f4f6f3;font-family:Inter,Arial,sans-serif;color:#1f2a1a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f3;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #e2e8d8;overflow:hidden;">
            <tr>
              <td style="background:#1a3c10;color:#ffffff;padding:20px 28px;">
                <div style="font-size:12px;letter-spacing:0.18em;text-transform:uppercase;opacity:0.7;">Samax · Revisão de fatura</div>
                <div style="font-size:18px;font-weight:700;margin-top:4px;">Fatura ${escapeHtml(statusLabel)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;font-size:14px;line-height:1.55;">
                <p style="margin:0 0 16px 0;">Uma fatura recebida pelo inbox de assinaturas precisa da sua atenção.</p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;font-size:13px;">
                  <tr>
                    <td style="padding:6px 0;color:#5a6b4f;width:140px;">Remetente</td>
                    <td style="padding:6px 0;font-family:monospace;">${escapeHtml(imp.fromEmail)}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#5a6b4f;">Assunto</td>
                    <td style="padding:6px 0;">${escapeHtml(imp.subject || "(sem assunto)")}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#5a6b4f;">SaaS vinculado</td>
                    <td style="padding:6px 0;">${saasName ? escapeHtml(saasName) : '<span style="color:#a1735a;">não identificado</span>'}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#5a6b4f;">Valor extraído</td>
                    <td style="padding:6px 0;font-family:monospace;">${escapeHtml(amountLabel)}</td>
                  </tr>
                  ${imp.errorMessage ? `<tr><td style="padding:6px 0;color:#5a6b4f;">Erro</td><td style="padding:6px 0;color:#9b2c2c;">${escapeHtml(imp.errorMessage)}</td></tr>` : ""}
                </table>
                <div style="margin-top:24px;text-align:center;">
                  <a href="${escapeHtml(focusUrl)}" style="display:inline-block;background:#1a3c10;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:9999px;font-weight:600;font-size:14px;">Abrir importação</a>
                </div>
                <p style="margin:24px 0 0 0;color:#5a6b4f;font-size:12px;">Esta notificação foi enviada porque você cadastrou um destinatário em <strong>Configurações → Notificações</strong>. Para parar de recebê-las, ajuste as preferências por SaaS ou globalmente.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  return { subject, text, html };
}

/**
 * Send a "needs review" notification for the given import. Safe to call from
 * anywhere — it loads its own context, swallows errors (logs them), and is a
 * no-op if no recipient is configured.
 */
export async function notifyImportNeedsReview(importId: number): Promise<void> {
  try {
    const [imp] = await db
      .select()
      .from(emailImportsTable)
      .where(eq(emailImportsTable.id, importId));
    if (!imp) {
      logger.warn({ importId }, "notifyImportNeedsReview: import not found");
      return;
    }
    if (imp.parsedStatus !== "unmatched" && imp.parsedStatus !== "failed") {
      return;
    }

    const settings = await loadSettings();
    const saas = imp.saasId
      ? (
          await db
            .select({
              id: saasSubscriptionsTable.id,
              name: saasSubscriptionsTable.name,
              notifyEmailOverride: saasSubscriptionsTable.notifyEmailOverride,
              notificationsEnabled: saasSubscriptionsTable.notificationsEnabled,
            })
            .from(saasSubscriptionsTable)
            .where(eq(saasSubscriptionsTable.id, imp.saasId))
        )[0] ?? null
      : null;

    const decision = decideNotification({
      status: imp.parsedStatus,
      globalNotifyEmail: settings?.notifyEmail ?? null,
      notifyOnUnmatched: settings?.notifyOnUnmatched ?? true,
      notifyOnFailed: settings?.notifyOnFailed ?? true,
      saas: saas
        ? {
            notifyEmailOverride: saas.notifyEmailOverride,
            notificationsEnabled: saas.notificationsEnabled,
          }
        : null,
    });

    if (!decision.shouldNotify || !decision.recipient) {
      logger.info(
        { importId, reason: decision.reason },
        "notifyImportNeedsReview: skipped",
      );
      return;
    }

    const focusUrl = buildFocusUrl(settings?.appBaseUrl ?? null, imp.id);
    const rendered = renderNotificationEmail({
      imp,
      saasName: saas?.name ?? null,
      focusUrl,
    });

    const result = await sendEmail({
      to: decision.recipient,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });

    logger.info(
      { importId, recipient: decision.recipient, providerId: result.id },
      "notifyImportNeedsReview: sent",
    );
  } catch (err) {
    logger.error({ err, importId }, "notifyImportNeedsReview failed");
  }
}

# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite (wouter, TanStack Query, shadcn/ui, Tailwind CSS)
- **AI extraction**: OpenRouter (`@workspace/integrations-openrouter-ai`) — model `deepseek/deepseek-chat-v3.1` (text), model `google/gemini-2.5-flash` (vision OCR for scanned PNG/JPG/WEBP/GIF invoice attachments)
- **Email (transactional + inbound)**: Resend — provider abstracted in `artifacts/api-server/src/lib/email/` behind a single `EMAIL_PROVIDER` constant. Inbound JSON webhook verified via Svix; outbound via Resend SDK. PDF attachments parsed via `pdf-parse`; image attachments OCR'd via the vision model above.
- **Test runner**: Vitest (api-server) — `pnpm --filter @workspace/api-server run test`

## Artifacts

- **Samax SaaS Management** (`artifacts/samax-saas`) — Main frontend at `/`. React + Vite dashboard for managing SaaS subscriptions. Dark green Samax brand (#1a3c10). Uses Manrope + Inter fonts + Material Symbols Outlined.
- **API Server** (`artifacts/api-server`) — Express 5 backend at `/api`. Handles SaaS subscriptions, users, billing, and inbound-email invoice parsing.

## Key Pages

- `/` — Gestão de Assinaturas SaaS: summary cards, inventory table, create SaaS modal, user details modal, banner alerting unreviewed email imports.
- `/saas/:id/billing` — Billing page for a specific SaaS subscription, with an "Origem" column (Email / API / Manual).
- `/importacoes` — Review queue for invoices received by email. Lists all `email_imports`, lets the user inspect raw text, retry extraction, manually assign to a SaaS, or discard. Honors `?focus=<id>` to deep-link the detail sheet (used by review-notification emails).
- `/configuracoes` — Notification preferences. Sets the global "needs review" recipient, per-status toggles (unmatched/failed), the public app base URL used to build email links, and per-SaaS overrides (alternate recipient or full silencing).

## API Endpoints

### SaaS

- `GET /api/saas` — List all SaaS subscriptions
- `POST /api/saas` — Create a new SaaS subscription
- `GET /api/saas/summary` — Get portfolio summary stats
- `GET /api/saas/:id` — Get a single SaaS
- `PATCH /api/saas/:id` — Update a SaaS
- `GET /api/saas/:id/users` — Get users for a SaaS (with activeUsers count and lastLoginAt)
- `GET /api/saas/:id/billing` — Get billing details and history for a SaaS

### Inbound email

- `POST /api/inbound/email` — Resend Inbound webhook. Accepts `application/json` with the standard Resend event payload (`{ type, created_at, data: { from, subject, text, html, headers, attachments } }`). Verified via Svix signature headers (`svix-id`, `svix-timestamp`, `svix-signature` — also accepts the `webhook-*` aliases) using `RESEND_INBOUND_WEBHOOK_SECRET`. Always returns 200 to prevent provider retries on permanent errors. Deduplicates on `Message-ID` header (or a hash of from+subject+date+bodyLength).
- `GET /api/email-imports` — List imports (filter by `status=pending|matched|unmatched|failed|all`).
- `GET /api/email-imports/summary` — Aggregate counts (powers the dashboard banner).
- `GET /api/email-imports/:id` — Full import detail including raw text, PDF text, and extracted fields.
- `POST /api/email-imports/:id/retry` — Re-run AI extraction + matching.
- `POST /api/email-imports/:id/assign` — Manually link to a SaaS and create the billing record.
- `DELETE /api/email-imports/:id` — Discard the import (also deletes any auto-created billing record).

### Notifications

- `GET /api/notification-settings` — Fetch the singleton notification settings (auto-creates the row on first read).
- `PATCH /api/notification-settings` — Update `notifyEmail`, `notifyOnUnmatched`, `notifyOnFailed`, and `appBaseUrl`.
- `GET /api/saas-notifications` — List all SaaS with their `notifyEmailOverride` and `notificationsEnabled` fields.
- `PATCH /api/saas/:id/notifications` — Update the per-SaaS notification override and on/off flag.

## Database Schema

- `saas_subscriptions` — SaaS records (name, vendor, category, plan, monthly_cost, renewal_date, status, owner_name, icon, seats, **email_domain**).
- `saas_users` — Users per SaaS (name, email, is_active, last_login_at).
- `saas_billing_records` — Billing history (amount, billing_date, description, status, **source** = `email|api|manual`, **invoice_number**, **period_start**, **period_end**).
- `email_imports` — Inbound email log (message_id, from_email, from_name, subject, raw_text, pdf_text, extracted_data jsonb, parsed_status, saas_id, billing_record_id, error_message, received_at, **extraction_quality** integer 0-3 — count of {amount, billingDate, invoiceNumber} successfully filled by the LLM).
- `notification_settings` — Singleton row (id=1) with the global `notify_email`, `notify_on_unmatched`, `notify_on_failed` toggles, and `app_base_url` (used to build the deep-link `${app_base_url}/importacoes?focus=<id>` in notification emails).
- `saas_subscriptions.notify_email_override` (text, nullable) and `notifications_enabled` (bool, default true) — per-SaaS overrides applied when the import was matched to that SaaS.

## Email (Resend)

O provedor de email é abstraído em `artifacts/api-server/src/lib/email/` para que trocar de Resend para outro provedor seja uma alteração de uma única constante.

- `lib/email/provider.ts` — exporta a constante `EMAIL_PROVIDER` (default `"resend"`, sobrescritível via env `EMAIL_PROVIDER`).
- `lib/email/types.ts` — interface `EmailProviderAdapter` (verify+parse inbound, send outbound) e tipos normalizados (`NormalizedInboundEmail`, `SendEmailParams`).
- `lib/email/adapters/resend.ts` — adapter Resend (Svix para inbound, SDK `resend` para outbound).
- `lib/email/index.ts` — seleciona o adapter pela constante e expõe `emailProvider` + helper `sendEmail()`.

Para trocar de provedor: criar um novo adapter implementando `EmailProviderAdapter`, registrá-lo no map em `lib/email/index.ts`, e mudar `EMAIL_PROVIDER`.

### Inbound (Resend Inbound Email)

Faturas encaminhadas para o domínio configurado caem no webhook do Resend, são parseadas por LLM barato via OpenRouter (DeepSeek), batidas pelo domínio do remetente contra `saas_subscriptions.email_domain` e gravadas como `saas_billing_records` (`source='email'`). Faturas sem match ou com falha vão para `/importacoes`.

#### Resend configuration

1. No Resend Dashboard → **Domains**, verificar o domínio (ex: `samax.io`) com os registros `SPF`, `DKIM` e `MX` exibidos pelo Resend.
2. **Inbound** → criar um endpoint inbound:
   - Endereço de inbox (ex: `subscriptions@samax.io`).
   - Destination URL: `https://<DOMAIN>/api/inbound/email`
   - Copiar o **Webhook Secret** exibido e salvar como `RESEND_INBOUND_WEBHOOK_SECRET` em Workspace → Secrets.
3. O endereço público fica `subscriptions@samax.io`. Usuários encaminham (ou criam regra de auto-forward) faturas para esse endereço.

### Outbound (Resend Send)

O helper `sendEmail({to, subject, html, text})` em `lib/email` envia transacionais via API Resend.

### Review notifications

Quando `processEmailImport` (intake inicial e retry) finaliza um import com status `unmatched` ou `failed`, ele dispara `notifyImportNeedsReview(importId)` em modo fire-and-forget (`lib/notifyImportReview.ts`). O notificador:

1. Carrega a singleton `notification_settings`.
2. Resolve o destinatário (`saas.notify_email_override` > `notification_settings.notify_email`) e respeita os toggles globais por status + a flag `notifications_enabled` da SaaS quando matchada.
3. Renderiza um email HTML/text com os campos extraídos, link `${appBaseUrl}/importacoes?focus=<id>` (relativo se `appBaseUrl` não for configurado), e envia via `sendEmail`.
4. Falhas (incluindo `RESEND_API_KEY` ausente) são logadas mas nunca quebram o pipeline de import.

A configuração é feita em `/configuracoes` na UI.

### Required env / secrets

- `RESEND_API_KEY` — chave da API Resend (envio outbound). Salvar como **Secret**.
- `RESEND_INBOUND_WEBHOOK_SECRET` — segredo do webhook inbound exibido no dashboard Resend. Salvar como **Secret**. Enquanto não estiver presente, o webhook continua respondendo 200 mas rejeita todas as requisições com `reason: "webhook secret not configured"` (modo "always-200" para evitar retries).
- `RESEND_FROM_ADDRESS` (opcional) — endereço `From` padrão para outbound (ex: `Samax <notifications@samax.io>`). Default embutido caso ausente.
- `EMAIL_PROVIDER` (opcional) — sobrescreve a constante default `"resend"`. Apenas necessário ao adicionar novos adapters.
- `AI_INTEGRATIONS_OPENROUTER_API_KEY`, `AI_INTEGRATIONS_OPENROUTER_BASE_URL` — preenchidos automaticamente pela integração `openrouter-ai` (consumidos por `@workspace/integrations-openrouter-ai`).

### Matching logic

1. Extrai domínio do `from_email` (parte depois do `@`).
2. Faz lookup case-insensitive em `saas_subscriptions.email_domain`. Para domínios com mais de 2 partes, tenta também o último nível composto (`mail.openai.com` → `openai.com`).
3. Quando matchada, gera `saas_billing_records` com `source='email'`, status `paid`, e os campos extraídos. Quando não matchada, fica como `unmatched` no inbox.

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/db run seed` — seed the database with 8 SaaS demo entries (idempotent, skips if data exists)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Database Seeding

Run `pnpm --filter @workspace/db run seed` to populate the database with demo data:
- 8 SaaS subscriptions (HubSpot, Figma, Slack, ChatGPT Enterprise, Perplexity AI, Replit, GitHub, Notion), each with `email_domain` set so inbound emails are auto-matched.
- Each with realistic users (1–8 per SaaS) and 3 months of billing history.
- Script is idempotent and safe to run multiple times.

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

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
- **AI extraction**: OpenRouter (`@workspace/integrations-openrouter-ai`) — model `deepseek/deepseek-chat-v3.1`
- **Email ingestion**: SendGrid Inbound Parse → multipart webhook → `multer` + `pdf-parse`

## Artifacts

- **Samax SaaS Management** (`artifacts/samax-saas`) — Main frontend at `/`. React + Vite dashboard for managing SaaS subscriptions. Dark green Samax brand (#1a3c10). Uses Manrope + Inter fonts + Material Symbols Outlined.
- **API Server** (`artifacts/api-server`) — Express 5 backend at `/api`. Handles SaaS subscriptions, users, billing, and inbound-email invoice parsing.

## Key Pages

- `/` — Gestão de Assinaturas SaaS: summary cards, inventory table, create SaaS modal, user details modal, banner alerting unreviewed email imports.
- `/saas/:id/billing` — Billing page for a specific SaaS subscription, with an "Origem" column (Email / API / Manual).
- `/importacoes` — Review queue for invoices received by email. Lists all `email_imports`, lets the user inspect raw text, retry extraction, manually assign to a SaaS, or discard.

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

- `POST /api/inbound/email?token=$SENDGRID_INBOUND_SECRET` — SendGrid Inbound Parse webhook. Accepts `multipart/form-data` (fields: `from`, `subject`, `text`, `html`, `headers`, `date`, attachments). Always returns 200 to prevent SendGrid retries on parsing errors. Deduplicates on `Message-ID` header (or hash of from+subject+date+bodyLength).
- `GET /api/email-imports` — List imports (filter by `status=pending|matched|unmatched|failed|all`).
- `GET /api/email-imports/summary` — Aggregate counts (powers the dashboard banner).
- `GET /api/email-imports/:id` — Full import detail including raw text, PDF text, and extracted fields.
- `POST /api/email-imports/:id/retry` — Re-run AI extraction + matching.
- `POST /api/email-imports/:id/assign` — Manually link to a SaaS and create the billing record.
- `DELETE /api/email-imports/:id` — Discard the import (also deletes any auto-created billing record).

## Database Schema

- `saas_subscriptions` — SaaS records (name, vendor, category, plan, monthly_cost, renewal_date, status, owner_name, icon, seats, **email_domain**).
- `saas_users` — Users per SaaS (name, email, is_active, last_login_at).
- `saas_billing_records` — Billing history (amount, billing_date, description, status, **source** = `email|api|manual`, **invoice_number**, **period_start**, **period_end**).
- `email_imports` — Inbound email log (message_id, from_email, from_name, subject, raw_text, pdf_text, extracted_data jsonb, parsed_status, saas_id, billing_record_id, error_message, received_at).

## Inbound Email Setup

Faturas encaminhadas para o domínio configurado caem no webhook do SendGrid Inbound Parse, são parseadas por LLM barato via OpenRouter (DeepSeek), batidas pelo domínio do remetente contra `saas_subscriptions.email_domain` e gravadas como `saas_billing_records` (`source='email'`). Faturas sem match ou com falha vão para `/importacoes`.

### SendGrid configuration

1. Apontar registro `MX` do subdomínio escolhido (ex: `inbox.samax.io`) para `mx.sendgrid.net` (priority 10).
2. SendGrid → Settings → Inbound Parse → Add Host & URL:
   - Hostname: `inbox.samax.io`
   - Destination URL: `https://<DOMAIN>/api/inbound/email?token=<SENDGRID_INBOUND_SECRET>`
   - Marcar **POST the raw, full MIME message** OFF (queremos os campos parseados).
   - Marcar **Send Grid will check incoming emails for spam** ON (opcional).
3. O endereço público fica `qualquer-coisa@inbox.samax.io`. O usuário deve cadastrar (ou auto-forwardar) para `subscriptions@inbox.samax.io`.

### Required env / secrets

- `SENDGRID_INBOUND_SECRET` — token compartilhado validado em `?token=...`. Salve este valor como **Secret** (Workspace → Secrets), não como variável em `.replit`. Enquanto o valor não estiver salvo, o webhook continua respondendo 200 mas rejeita todos os tokens (modo "always-200" para o SendGrid).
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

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

## Artifacts

- **Samax SaaS Management** (`artifacts/samax-saas`) — Main frontend at `/`. React + Vite dashboard for managing SaaS subscriptions. Dark green Samax brand (#1a3c10). Uses Manrope + Inter fonts + Material Symbols Outlined.
- **API Server** (`artifacts/api-server`) — Express 5 backend at `/api`. Handles SaaS subscriptions, users, and billing.

## Key Pages

- `/` — Gestão de Assinaturas SaaS: summary cards, inventory table, create SaaS modal, user details modal
- `/saas/:id/billing` — Billing page for a specific SaaS subscription

## API Endpoints

- `GET /api/saas` — List all SaaS subscriptions
- `POST /api/saas` — Create a new SaaS subscription
- `GET /api/saas/summary` — Get portfolio summary stats
- `GET /api/saas/:id` — Get a single SaaS
- `GET /api/saas/:id/users` — Get users for a SaaS (with activeUsers count and lastLoginAt)
- `GET /api/saas/:id/billing` — Get billing details and history for a SaaS

## Database Schema

- `saas_subscriptions` — SaaS subscription records (name, vendor, category, plan, monthly_cost, renewal_date, status, owner_name, icon, seats)
- `saas_users` — Users per SaaS (name, email, is_active, last_login_at)
- `saas_billing_records` — Billing history (amount, billing_date, description, status)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/db run seed` — seed the database with 8 SaaS demo entries (idempotent, skips if data exists)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Database Seeding

Run `pnpm --filter @workspace/db run seed` to populate the database with demo data:
- 8 SaaS subscriptions: HubSpot, Figma, Slack, ChatGPT Enterprise, Perplexity AI, Replit, GitHub, Notion
- Each with realistic users (1–8 per SaaS) and 3 months of billing history
- Script is idempotent and safe to run multiple times

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

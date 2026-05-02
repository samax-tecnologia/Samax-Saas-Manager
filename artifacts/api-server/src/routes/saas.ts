import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, saasSubscriptionsTable, saasUsersTable, saasBillingRecordsTable } from "@workspace/db";
import {
  CreateSaasBody,
  UpdateSaasBody,
  GetSaasParams,
  GetSaasUsersParams,
  GetSaasBillingParams,
  ListSaasResponse,
  GetSaasResponse,
  GetSaasSummaryResponse,
  GetSaasUsersResponse,
  GetSaasBillingResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/saas", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(saasSubscriptionsTable)
    .leftJoin(
      db
        .select({
          saasId: saasUsersTable.saasId,
          activeCount: sql<number>`count(*)::int`.as("active_count"),
        })
        .from(saasUsersTable)
        .where(eq(saasUsersTable.isActive, true))
        .groupBy(saasUsersTable.saasId)
        .as("active_users"),
      eq(saasSubscriptionsTable.id, sql`active_users.saas_id`),
    );

  const saasItems = rows.map((row) => ({
    id: row.saas_subscriptions.id,
    name: row.saas_subscriptions.name,
    vendor: row.saas_subscriptions.vendor,
    category: row.saas_subscriptions.category,
    plan: row.saas_subscriptions.plan,
    monthlyCost: row.saas_subscriptions.monthlyCost,
    renewalDate: row.saas_subscriptions.renewalDate,
    status: row.saas_subscriptions.status,
    ownerName: row.saas_subscriptions.ownerName,
    ...(row.saas_subscriptions.logoUrl != null ? { logoUrl: row.saas_subscriptions.logoUrl } : {}),
    iconName: row.saas_subscriptions.iconName,
    iconColor: row.saas_subscriptions.iconColor,
    iconBg: row.saas_subscriptions.iconBg,
    activeUsers: row.active_users?.activeCount ?? 0,
    totalSeats: row.saas_subscriptions.totalSeats,
    ...(row.saas_subscriptions.emailDomain != null ? { emailDomain: row.saas_subscriptions.emailDomain } : {}),
    createdAt: row.saas_subscriptions.createdAt.toISOString(),
  }));

  res.json(ListSaasResponse.parse(saasItems));
});

router.post("/saas", async (req, res): Promise<void> => {
  const parsed = CreateSaasBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const [saas] = await db
    .insert(saasSubscriptionsTable)
    .values({
      name: data.name,
      vendor: data.vendor,
      category: data.category,
      plan: data.plan,
      monthlyCost: data.monthlyCost,
      renewalDate: data.renewalDate,
      ownerName: data.ownerName,
      logoUrl: data.logoUrl ?? null,
      iconName: data.iconName ?? "cloud_sync",
      iconColor: data.iconColor ?? "text-primary",
      iconBg: data.iconBg ?? "bg-surface-container",
      totalSeats: data.totalSeats ?? 0,
      emailDomain: data.emailDomain?.toLowerCase() ?? null,
      status: "active",
    })
    .returning();

  res.status(201).json(
    GetSaasResponse.parse({
      ...saas,
      ...(saas.logoUrl != null ? { logoUrl: saas.logoUrl } : { logoUrl: undefined }),
      activeUsers: 0,
      monthlyCost: saas.monthlyCost,
      createdAt: saas.createdAt.toISOString(),
    }),
  );
});

router.get("/saas/summary", async (_req, res): Promise<void> => {
  const subs = await db.select().from(saasSubscriptionsTable);
  const totalMonthlyCost = subs.reduce((acc, s) => acc + s.monthlyCost, 0);
  const activeSubscriptions = subs.filter((s) => s.status === "active").length;

  const userCounts = await db
    .select({
      count: sql<number>`count(*)::int`.as("count"),
    })
    .from(saasUsersTable)
    .where(eq(saasUsersTable.isActive, true));

  const totalActiveUsers = userCounts[0]?.count ?? 0;
  const avgCostPerUser = totalActiveUsers > 0 ? totalMonthlyCost / totalActiveUsers : 0;

  const categoryTotals: Record<string, number> = {};
  for (const s of subs) {
    categoryTotals[s.category] = (categoryTotals[s.category] ?? 0) + s.monthlyCost;
  }

  let topCategoryName = "N/A";
  let topCategoryAmount = 0;
  for (const [cat, amount] of Object.entries(categoryTotals)) {
    if (amount > topCategoryAmount) {
      topCategoryName = cat;
      topCategoryAmount = amount;
    }
  }

  res.json(
    GetSaasSummaryResponse.parse({
      totalMonthlyCost,
      totalSubscriptions: subs.length,
      activeSubscriptions,
      avgCostPerUser,
      topCategoryName,
      topCategoryAmount,
    }),
  );
});

router.get("/saas/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetSaasParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [saas] = await db
    .select()
    .from(saasSubscriptionsTable)
    .where(eq(saasSubscriptionsTable.id, params.data.id));

  if (!saas) {
    res.status(404).json({ error: "SaaS not found" });
    return;
  }

  const activeUsersResult = await db
    .select({ count: sql<number>`count(*)::int`.as("count") })
    .from(saasUsersTable)
    .where(and(eq(saasUsersTable.saasId, saas.id), eq(saasUsersTable.isActive, true)));

  const activeUsers = activeUsersResult[0]?.count ?? 0;

  res.json(
    GetSaasResponse.parse({
      ...saas,
      ...(saas.logoUrl != null ? { logoUrl: saas.logoUrl } : { logoUrl: undefined }),
      activeUsers,
      monthlyCost: saas.monthlyCost,
      createdAt: saas.createdAt.toISOString(),
    }),
  );
});

router.patch("/saas/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const body = UpdateSaasBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (body.data.name !== undefined) updateData.name = body.data.name;
  if (body.data.vendor !== undefined) updateData.vendor = body.data.vendor;
  if (body.data.category !== undefined) updateData.category = body.data.category;
  if (body.data.plan !== undefined) updateData.plan = body.data.plan;
  if (body.data.monthlyCost !== undefined) updateData.monthlyCost = body.data.monthlyCost;
  if (body.data.renewalDate !== undefined) updateData.renewalDate = body.data.renewalDate;
  if (body.data.ownerName !== undefined) updateData.ownerName = body.data.ownerName;
  if (body.data.status !== undefined) updateData.status = body.data.status;
  if (body.data.logoUrl !== undefined) updateData.logoUrl = body.data.logoUrl;
  if (body.data.iconName !== undefined) updateData.iconName = body.data.iconName;
  if (body.data.iconColor !== undefined) updateData.iconColor = body.data.iconColor;
  if (body.data.iconBg !== undefined) updateData.iconBg = body.data.iconBg;
  if (body.data.totalSeats !== undefined) updateData.totalSeats = body.data.totalSeats;
  if (body.data.emailDomain !== undefined)
    updateData.emailDomain = body.data.emailDomain ? body.data.emailDomain.toLowerCase() : null;

  if (Object.keys(updateData).length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  const [updated] = await db
    .update(saasSubscriptionsTable)
    .set(updateData)
    .where(eq(saasSubscriptionsTable.id, id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "SaaS not found" });
    return;
  }

  const activeUsersResult = await db
    .select({ count: sql<number>`count(*)::int`.as("count") })
    .from(saasUsersTable)
    .where(and(eq(saasUsersTable.saasId, updated.id), eq(saasUsersTable.isActive, true)));

  const activeUsers = activeUsersResult[0]?.count ?? 0;

  res.json(
    GetSaasResponse.parse({
      ...updated,
      ...(updated.logoUrl != null ? { logoUrl: updated.logoUrl } : { logoUrl: undefined }),
      activeUsers,
      monthlyCost: updated.monthlyCost,
      createdAt: updated.createdAt.toISOString(),
    }),
  );
});

router.get("/saas/:id/users", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetSaasUsersParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [saas] = await db
    .select()
    .from(saasSubscriptionsTable)
    .where(eq(saasSubscriptionsTable.id, params.data.id));

  if (!saas) {
    res.status(404).json({ error: "SaaS not found" });
    return;
  }

  const users = await db
    .select()
    .from(saasUsersTable)
    .where(eq(saasUsersTable.saasId, params.data.id));

  const activeUsers = users.filter((u) => u.isActive).length;

  res.json(
    GetSaasUsersResponse.parse({
      saasId: saas.id,
      saasName: saas.name,
      activeUsers,
      totalUsers: users.length,
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      })),
    }),
  );
});

router.get("/saas/:id/billing", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetSaasBillingParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [saas] = await db
    .select()
    .from(saasSubscriptionsTable)
    .where(eq(saasSubscriptionsTable.id, params.data.id));

  if (!saas) {
    res.status(404).json({ error: "SaaS not found" });
    return;
  }

  const billingRecords = await db
    .select()
    .from(saasBillingRecordsTable)
    .where(eq(saasBillingRecordsTable.saasId, params.data.id))
    .orderBy(sql`billing_date DESC`);

  res.json(
    GetSaasBillingResponse.parse({
      saasId: saas.id,
      saasName: saas.name,
      plan: saas.plan,
      monthlyCost: saas.monthlyCost,
      renewalDate: saas.renewalDate,
      nextBillingAmount: saas.monthlyCost,
      billingHistory: billingRecords.map((b) => ({
        id: b.id,
        amount: b.amount,
        billingDate: b.billingDate,
        description: b.description,
        status: b.status,
        source: b.source,
        invoiceNumber: b.invoiceNumber,
        periodStart: b.periodStart,
        periodEnd: b.periodEnd,
      })),
    }),
  );
});

export default router;

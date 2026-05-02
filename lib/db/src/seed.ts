import { db } from "./index.js";
import { saasSubscriptionsTable, saasUsersTable, saasBillingRecordsTable } from "./schema/saas.js";
import { count } from "drizzle-orm";

async function seed() {
  const [existing] = await db.select({ n: count() }).from(saasSubscriptionsTable);
  if ((existing?.n ?? 0) > 0) {
    console.log("Database already seeded — skipping.");
    return;
  }

  console.log("Seeding database with SaaS demo data...");

  const subscriptions = await db
    .insert(saasSubscriptionsTable)
    .values([
      {
        name: "HubSpot",
        vendor: "HubSpot Inc.",
        category: "Marketing",
        plan: "Marketing Hub Professional",
        monthlyCost: 4250,
        renewalDate: "2024-11-12",
        status: "active",
        ownerName: "Ana Silva",
        emailDomain: "hubspot.com",
        iconName: "hub",
        iconColor: "text-orange-600",
        iconBg: "bg-orange-50",
        totalSeats: 20,
      },
      {
        name: "Figma",
        vendor: "Figma Inc.",
        category: "Design",
        plan: "Enterprise Plan",
        monthlyCost: 1840,
        renewalDate: "2024-11-05",
        status: "active",
        ownerName: "Lucas Rocha",
        emailDomain: "figma.com",
        iconName: "brush",
        iconColor: "text-purple-600",
        iconBg: "bg-purple-50",
        totalSeats: 12,
      },
      {
        name: "Slack",
        vendor: "Salesforce Inc.",
        category: "Comunicação",
        plan: "Business+",
        monthlyCost: 2150,
        renewalDate: "2024-11-21",
        status: "active",
        ownerName: "Carla Mendes",
        emailDomain: "slack.com",
        iconName: "forum",
        iconColor: "text-pink-600",
        iconBg: "bg-pink-50",
        totalSeats: 90,
      },
      {
        name: "ChatGPT Enterprise",
        vendor: "OpenAI",
        category: "AI & ML",
        plan: "OpenAI API + Plus",
        monthlyCost: 3820,
        renewalDate: "2024-10-15",
        status: "active",
        ownerName: "Dev Team",
        emailDomain: "openai.com",
        iconName: "psychology",
        iconColor: "text-teal-600",
        iconBg: "bg-teal-50",
        totalSeats: 25,
      },
      {
        name: "Perplexity AI",
        vendor: "Perplexity AI Inc.",
        category: "AI & ML",
        plan: "Pro Team",
        monthlyCost: 510,
        renewalDate: "2024-11-28",
        status: "active",
        ownerName: "Beto Costa",
        emailDomain: "perplexity.ai",
        iconName: "search_insights",
        iconColor: "text-blue-600",
        iconBg: "bg-blue-50",
        totalSeats: 5,
      },
      {
        name: "Replit",
        vendor: "Replit Inc.",
        category: "Desenvolvimento",
        plan: "Teams Pro",
        monthlyCost: 1710.5,
        renewalDate: "2024-11-15",
        status: "active",
        ownerName: "Core Tech",
        emailDomain: "replit.com",
        iconName: "code",
        iconColor: "text-indigo-600",
        iconBg: "bg-indigo-50",
        totalSeats: 10,
      },
      {
        name: "GitHub",
        vendor: "Microsoft Corp.",
        category: "Desenvolvimento",
        plan: "Enterprise",
        monthlyCost: 980,
        renewalDate: "2024-12-01",
        status: "active",
        ownerName: "Core Tech",
        emailDomain: "github.com",
        iconName: "code_blocks",
        iconColor: "text-gray-700",
        iconBg: "bg-gray-100",
        totalSeats: 15,
      },
      {
        name: "Notion",
        vendor: "Notion Labs Inc.",
        category: "Produtividade",
        plan: "Business Plan",
        monthlyCost: 720,
        renewalDate: "2024-11-20",
        status: "active",
        ownerName: "Ops Team",
        emailDomain: "notion.so",
        iconName: "description",
        iconColor: "text-stone-700",
        iconBg: "bg-stone-100",
        totalSeats: 30,
      },
    ])
    .returning();

  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

  for (const sub of subscriptions) {
    const userCount = sub.totalSeats <= 5 ? 1 : sub.totalSeats <= 15 ? 2 : sub.totalSeats <= 25 ? 3 : 8;
    const activeCount = Math.max(1, userCount - 1);

    const users = [];
    const names = [
      ["Ana Silva", "ana.silva@samax.com.br"],
      ["Lucas Rocha", "lucas.rocha@samax.com.br"],
      ["Carla Mendes", "carla.mendes@samax.com.br"],
      ["Dev Team A", "dev.a@samax.com.br"],
      ["Dev Team B", "dev.b@samax.com.br"],
      ["Beto Costa", "beto.costa@samax.com.br"],
      ["Ops Lead", "ops.lead@samax.com.br"],
      ["Tech Lead", "tech.lead@samax.com.br"],
    ];

    for (let i = 0; i < userCount; i++) {
      const [name, email] = names[i % names.length];
      users.push({
        saasId: sub.id,
        name: `${name}`,
        email: email,
        isActive: i < activeCount,
        lastLoginAt: i < activeCount ? daysAgo(Math.floor(Math.random() * 7)) : daysAgo(30 + Math.floor(Math.random() * 60)),
      });
    }

    await db.insert(saasUsersTable).values(users);

    const billingMonths = [
      { date: "2024-10-01", desc: "Fatura outubro 2024", status: "paid" },
      { date: "2024-09-01", desc: "Fatura setembro 2024", status: "paid" },
      { date: "2024-08-01", desc: "Fatura agosto 2024", status: "paid" },
    ];

    await db.insert(saasBillingRecordsTable).values(
      billingMonths.map((m) => ({
        saasId: sub.id,
        amount: sub.monthlyCost,
        billingDate: m.date,
        description: m.desc,
        status: m.status,
        source: "manual",
      })),
    );
  }

  console.log(`Seeded ${subscriptions.length} SaaS subscriptions with users and billing records.`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });

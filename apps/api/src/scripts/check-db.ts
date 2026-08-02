import { prisma } from "../lib/prisma.js";

const EXPECTED_TABLES = [
  "activities",
  "activity_events",
  "activity_sessions",
  "categories",
  "users",
] as const;

async function main() {
  if (!process.env["DATABASE_URL"]) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  }

  const [server] = await prisma.$queryRaw<{ version: string; now: Date }[]>`
    SELECT version() AS version, now() AS now
  `;
  console.log(`connection: ok`);
  console.log(`server:     ${server?.version.split(",")[0] ?? "unknown"}`);
  console.log(`now (UTC):  ${server?.now.toISOString() ?? "unknown"}`);

  const tables = await prisma.$queryRaw<{ table_name: string }[]>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;
  const present = new Set(tables.map((table) => table.table_name));
  const missing = EXPECTED_TABLES.filter((table) => !present.has(table));

  console.log(`tables:     ${[...present].join(", ") || "none"}`);

  const counts = {
    users: await prisma.user.count(),
    categories: await prisma.category.count(),
    activities: await prisma.activity.count(),
    sessions: await prisma.activitySession.count(),
    events: await prisma.activityEvent.count(),
  };
  console.log(`rows:       ${JSON.stringify(counts)}`);

  if (missing.length > 0) {
    throw new Error(`Missing tables: ${missing.join(", ")}. Run "npm run prisma:deploy".`);
  }

  console.log("schema:     ok");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

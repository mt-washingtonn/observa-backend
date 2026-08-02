import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

/**
 * Готовит отдельную базу для интеграционных тестов.
 *
 * Тесты создают и удаляют пользователей, поэтому гонять их по рабочей базе
 * нельзя. SQLite запрещён (§22), значит тестовая база — тот же PostgreSQL, но с
 * другим именем.
 */
const repoRoot = path.resolve(fileURLToPath(import.meta.url), "../..");
const envTestFile = path.join(repoRoot, ".env.test");

if (!existsSync(envTestFile)) {
  throw new Error(".env.test не найден. Скопируйте .env и замените имя базы на observa_test.");
}

// Читаем файл напрямую, а не через process.loadEnvFile: импорт @prisma/client
// выше уже подгрузил рабочий .env, а loadEnvFile существующие переменные не
// перезаписывает — и скрипт мигрировал бы рабочую базу вместо тестовой.
const testUrl = parseEnv(readFileSync(envTestFile, "utf8"))["DATABASE_URL"];

if (typeof testUrl !== "string" || testUrl.length === 0) {
  throw new Error("DATABASE_URL не задана в .env.test");
}

const parsed = new URL(testUrl);
const testDatabaseName = parsed.pathname.replace(/^\//, "");

if (!testDatabaseName.endsWith("_test")) {
  // Защита от опечатки в .env.test: скрипт создаёт и мигрирует базу, и указать
  // здесь рабочую базу означало бы применить миграции не туда.
  throw new Error(`Имя тестовой базы должно оканчиваться на _test, получено: ${testDatabaseName}`);
}

// Подключаемся к служебной базе postgres: создать базу можно только извне неё.
const adminUrl = new URL(testUrl);
adminUrl.pathname = "/postgres";

const admin = new PrismaClient({ datasourceUrl: adminUrl.toString() });

try {
  const existing = await admin.$queryRawUnsafe<{ datname: string }[]>(
    "SELECT datname FROM pg_database WHERE datname = $1",
    testDatabaseName,
  );

  if (existing.length === 0) {
    // CREATE DATABASE не выполняется внутри транзакции, поэтому $executeRawUnsafe,
    // а не $transaction. Имя проверено регулярным выражением выше.
    await admin.$executeRawUnsafe(`CREATE DATABASE "${testDatabaseName}"`);
    console.log(`создана база ${testDatabaseName}`);
  } else {
    console.log(`база ${testDatabaseName} уже существует`);
  }
} finally {
  await admin.$disconnect();
}

// CLI Prisma запускается напрямую текущим Node, без npx и без оболочки: Node 24
// отказывается выполнять .cmd без shell, а shell требует экранирования аргументов.
const require = createRequire(import.meta.url);
const prismaPackageJson = require.resolve("prisma/package.json");
const prismaBin = (
  JSON.parse(readFileSync(prismaPackageJson, "utf8")) as { bin: { prisma: string } }
).bin.prisma;
const prismaCli = path.join(path.dirname(prismaPackageJson), prismaBin);

execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
  cwd: repoRoot,
  env: { ...process.env, DATABASE_URL: testUrl },
  stdio: "inherit",
});

console.log(`тестовая база ${testDatabaseName} готова`);

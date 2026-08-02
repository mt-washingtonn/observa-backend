import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Загрузка .env выполняется явно, как и в prisma.config.ts: в проекте нет
// фреймворка, который делал бы это неявно, а расхождение между CLI Prisma и
// кодом приложения приводило бы к разным источникам конфигурации.
const repoRoot = path.resolve(fileURLToPath(import.meta.url), "../../../../..");
const envFile = path.join(repoRoot, ".env");

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} не задана. Скопируйте .env.example в .env и заполните значения.`);
  }

  return value;
}

export const DATABASE_URL = requireEnv("DATABASE_URL");

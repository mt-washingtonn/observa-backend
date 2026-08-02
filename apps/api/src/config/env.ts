import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

// Загрузка .env выполняется явно, как и в prisma.config.ts: в проекте нет
// фреймворка, который делал бы это неявно, а расхождение между CLI Prisma и
// кодом приложения приводило бы к разным источникам конфигурации.
const repoRoot = path.resolve(fileURLToPath(import.meta.url), "../../../../..");

// Тесты работают с отдельной базой, чтобы не затирать рабочие данные (§22).
const envFile = path.join(repoRoot, process.env["NODE_ENV"] === "test" ? ".env.test" : ".env");

/**
 * Значения из файла перекрывают уже установленные переменные окружения.
 *
 * Это не придирка к стилю: импорт `@prisma/client` сам подгружает `.env`, а
 * `process.loadEnvFile` существующие переменные не трогает. Без принудительной
 * перезаписи `.env.test` проигрывал бы гонку импортов, и тесты шли бы по рабочей
 * базе.
 */
if (existsSync(envFile)) {
  const parsed = parseEnv(readFileSync(envFile, "utf8"));

  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === "string") {
      process.env[key] = value;
    }
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} не задана. Скопируйте .env.example в .env и заполните значения.`);
  }

  return value;
}

function optionalEnv(name: string, fallback: string): string {
  const value = process.env[name];

  return value && value.length > 0 ? value : fallback;
}

export const DATABASE_URL = requireEnv("DATABASE_URL");

export const NODE_ENV = optionalEnv("NODE_ENV", "development");

export const IS_PRODUCTION = NODE_ENV === "production";

export const IS_TEST = NODE_ENV === "test";

export const PORT = Number.parseInt(optionalEnv("PORT", "3000"), 10);

// Секрет не имеет значения по умолчанию намеренно: молчаливый fallback означал бы,
// что production можно запустить с предсказуемым ключом подписи токенов (§21).
export const JWT_SECRET = requireEnv("JWT_SECRET");

export const JWT_EXPIRES_IN = optionalEnv("JWT_EXPIRES_IN", "7d");

export const CORS_ORIGIN = optionalEnv("CORS_ORIGIN", "http://localhost:5173");

// Тела запросов на этом этапе содержат только email, пароль и короткие тексты.
export const BODY_LIMIT = optionalEnv("BODY_LIMIT", "100kb");

// Десять попыток входа за окно — для человека с запасом, для перебора мало.
// В тестах предел поднят: иначе сценарии исчерпывали бы его друг за другом, а
// сам лимит проверяется отдельным тестом с собственным приложением.
export const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_RATE_LIMIT_MAX = Number.parseInt(
  optionalEnv("AUTH_RATE_LIMIT_MAX", IS_TEST ? "1000" : "10"),
  10,
);

if (Number.isNaN(PORT) || PORT <= 0 || PORT > 65535) {
  throw new Error(`PORT должен быть числом от 1 до 65535, получено: ${process.env["PORT"]}`);
}

if (JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET должен быть не короче 32 символов, иначе подпись легко подобрать.");
}

// Последний рубеж: если тесты почему-то смотрят не в тестовую базу, лучше упасть
// сразу, чем удалить рабочие данные в afterEach.
if (IS_TEST && !DATABASE_URL.includes("_test")) {
  throw new Error(
    "NODE_ENV=test, но DATABASE_URL не указывает на тестовую базу. Проверьте .env.test.",
  );
}

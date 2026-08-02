import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Not a usable credential: authentication arrives in stage 2 (bcrypt).
// This value exists only so the NOT NULL column can be filled in local development.
const PLACEHOLDER_PASSWORD_HASH = "seed-placeholder-not-a-valid-credential";

const SEED_USER_EMAIL = "dev@observa.local";

const SEED_CATEGORIES = [
  { name: "Исправление бага", description: "Локализация и устранение дефекта" },
  { name: "Интеграция API", description: "Подключение backend-эндпоинта к клиенту" },
  { name: "Вёрстка", description: "Разметка и стилизация интерфейса" },
  { name: "Рефакторинг", description: "Изменение структуры кода без изменения поведения" },
];

async function main() {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("Seed is intended for local development only");
  }

  const user = await prisma.user.upsert({
    where: { email: SEED_USER_EMAIL },
    update: {},
    create: { email: SEED_USER_EMAIL, passwordHash: PLACEHOLDER_PASSWORD_HASH },
  });

  for (const category of SEED_CATEGORIES) {
    await prisma.category.upsert({
      where: { userId_name: { userId: user.id, name: category.name } },
      update: { description: category.description },
      create: { userId: user.id, ...category },
    });
  }

  const categoryCount = await prisma.category.count({ where: { userId: user.id } });
  console.log(`Seeded user ${user.email} with ${categoryCount} categories`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, API_PREFIX } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { createTestUser, resetDatabase } from "../../test/helpers.js";
import type { TestUser } from "../../test/helpers.js";

const app = createApp();
const url = `${API_PREFIX}/categories`;

let user: TestUser;

beforeEach(async () => {
  await resetDatabase();
  user = await createTestUser(app);
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("POST /categories", () => {
  it("создаёт категорию", async () => {
    const response = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "Исправление бага", description: "Починка дефектов" });

    expect(response.status).toBe(201);
    expect(response.body.category).toMatchObject({
      name: "Исправление бага",
      description: "Починка дефектов",
    });
    expect(response.body.category.id).toEqual(expect.any(String));
  });

  it("допускает категорию без описания", async () => {
    const response = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "Вёрстка" });

    expect(response.status).toBe(201);
    expect(response.body.category.description).toBeNull();
  });

  it("отклоняет повторное имя у одного пользователя", async () => {
    await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "Рефакторинг" });

    const response = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "Рефакторинг" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
  });

  it("разрешает одинаковые имена у разных пользователей", async () => {
    const other = await createTestUser(app);

    await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "Вёрстка" });

    const response = await request(app)
      .post(url)
      .set(...other.auth)
      .send({ name: "Вёрстка" });

    expect(response.status).toBe(201);
  });

  it("отклоняет пустое имя", async () => {
    const response = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "   " });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("отклоняет имя длиннее ограничения колонки", async () => {
    const response = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "x".repeat(101) });

    expect(response.status).toBe(400);
  });

  it("требует аутентификации", async () => {
    const response = await request(app).post(url).send({ name: "Вёрстка" });

    expect(response.status).toBe(401);
  });
});

describe("GET /categories", () => {
  it("возвращает категории по алфавиту", async () => {
    for (const name of ["Рефакторинг", "Вёрстка", "Интеграция API"]) {
      await request(app)
        .post(url)
        .set(...user.auth)
        .send({ name });
    }

    const response = await request(app)
      .get(url)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.categories.map((c: { name: string }) => c.name)).toEqual([
      "Вёрстка",
      "Интеграция API",
      "Рефакторинг",
    ]);
  });

  it("не показывает категории другого пользователя", async () => {
    const other = await createTestUser(app);

    await request(app)
      .post(url)
      .set(...other.auth)
      .send({ name: "Чужая категория" });

    const response = await request(app)
      .get(url)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.categories).toEqual([]);
  });
});

describe("PATCH /categories/:id", () => {
  async function createCategory(owner: TestUser, name: string): Promise<string> {
    const response = await request(app)
      .post(url)
      .set(...owner.auth)
      .send({ name });

    return response.body.category.id as string;
  }

  it("переименовывает категорию", async () => {
    const id = await createCategory(user, "Старое имя");

    const response = await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ name: "Новое имя" });

    expect(response.status).toBe(200);
    expect(response.body.category.name).toBe("Новое имя");
  });

  it("очищает описание значением null", async () => {
    const id = await createCategory(user, "С описанием");
    await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ description: "текст" });

    const response = await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ description: null });

    expect(response.status).toBe(200);
    expect(response.body.category.description).toBeNull();
  });

  it("не трогает описание, если поле не передано", async () => {
    const id = await createCategory(user, "Категория");
    await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ description: "сохранить" });

    const response = await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ name: "Переименована" });

    expect(response.body.category.description).toBe("сохранить");
  });

  it("отклоняет пустой запрос", async () => {
    const id = await createCategory(user, "Категория");

    const response = await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({});

    expect(response.status).toBe(400);
  });

  it("отклоняет переименование в уже занятое имя", async () => {
    await createCategory(user, "Занято");
    const id = await createCategory(user, "Свободно");

    const response = await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ name: "Занято" });

    expect(response.status).toBe(409);
  });

  it("разрешает сохранить то же имя без изменений", async () => {
    const id = await createCategory(user, "Без изменений");

    const response = await request(app)
      .patch(`${url}/${id}`)
      .set(...user.auth)
      .send({ name: "Без изменений" });

    expect(response.status).toBe(200);
  });

  it("не даёт изменить чужую категорию", async () => {
    const other = await createTestUser(app);
    const foreignId = await createCategory(other, "Чужая");

    const response = await request(app)
      .patch(`${url}/${foreignId}`)
      .set(...user.auth)
      .send({ name: "Захвачено" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("отклоняет идентификатор, не являющийся UUID", async () => {
    const response = await request(app)
      .patch(`${url}/not-a-uuid`)
      .set(...user.auth)
      .send({ name: "Имя" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("DELETE /categories/:id", () => {
  it("удаляет свою категорию", async () => {
    const created = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "На удаление" });

    const response = await request(app)
      .delete(`${url}/${created.body.category.id}`)
      .set(...user.auth);

    expect(response.status).toBe(204);

    const list = await request(app)
      .get(url)
      .set(...user.auth);

    expect(list.body.categories).toEqual([]);
  });

  it("не даёт удалить чужую категорию", async () => {
    const other = await createTestUser(app);
    const created = await request(app)
      .post(url)
      .set(...other.auth)
      .send({ name: "Чужая" });

    const response = await request(app)
      .delete(`${url}/${created.body.category.id}`)
      .set(...user.auth);

    expect(response.status).toBe(404);

    const stillThere = await prisma.category.findUnique({
      where: { id: created.body.category.id as string },
    });

    expect(stillThere).not.toBeNull();
  });

  it("сохраняет активности, оставляя их без категории", async () => {
    const created = await request(app)
      .post(url)
      .set(...user.auth)
      .send({ name: "Будет удалена" });
    const categoryId = created.body.category.id as string;

    // Активности появятся на этапе 4, поэтому запись создаётся напрямую:
    // проверяется поведение схемы onDelete: SetNull, а не будущий эндпоинт.
    const activity = await prisma.activity.create({
      data: { userId: user.id, categoryId, title: "Задача с категорией" },
    });

    await request(app)
      .delete(`${url}/${categoryId}`)
      .set(...user.auth)
      .expect(204);

    const afterDelete = await prisma.activity.findUnique({ where: { id: activity.id } });

    expect(afterDelete).not.toBeNull();
    expect(afterDelete?.categoryId).toBeNull();
  });
});

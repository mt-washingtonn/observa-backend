import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, API_PREFIX } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { createTestUser, resetDatabase } from "../../test/helpers.js";
import type { TestUser } from "../../test/helpers.js";

const app = createApp();
const url = `${API_PREFIX}/activities`;
const categoriesUrl = `${API_PREFIX}/categories`;

let user: TestUser;

beforeEach(async () => {
  await resetDatabase();
  user = await createTestUser(app);
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

async function createActivity(owner: TestUser, body: Record<string, unknown>) {
  return request(app)
    .post(url)
    .set(...owner.auth)
    .send(body);
}

async function createCategory(owner: TestUser, name: string): Promise<string> {
  const response = await request(app)
    .post(categoriesUrl)
    .set(...owner.auth)
    .send({ name });

  return response.body.category.id as string;
}

describe("POST /activities", () => {
  it("создаёт активность со статусом PLANNED", async () => {
    const response = await createActivity(user, { title: "Починить фильтр" });

    expect(response.status).toBe(201);
    expect(response.body.activity).toMatchObject({
      title: "Починить фильтр",
      status: "PLANNED",
      source: "MANUAL",
      activeSeconds: 0,
      hasOpenSession: false,
    });
    expect(response.body.activity.startedAt).toBeNull();
  });

  it("записывает событие CREATED", async () => {
    const response = await createActivity(user, { title: "Задача" });

    const events = await prisma.activityEvent.findMany({
      where: { activityId: response.body.activity.id as string },
    });

    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe("CREATED");
  });

  it("привязывает категорию и возвращает её в ответе", async () => {
    const categoryId = await createCategory(user, "Вёрстка");

    const response = await createActivity(user, { title: "Задача", categoryId });

    expect(response.status).toBe(201);
    expect(response.body.activity.category.name).toBe("Вёрстка");
  });

  it("не даёт привязать чужую категорию", async () => {
    const other = await createTestUser(app);
    const foreignCategory = await createCategory(other, "Чужая");

    const response = await createActivity(user, { title: "Задача", categoryId: foreignCategory });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("отклоняет пустой заголовок", async () => {
    const response = await createActivity(user, { title: "  " });

    expect(response.status).toBe(400);
  });

  it("требует аутентификации", async () => {
    const response = await request(app).post(url).send({ title: "Задача" });

    expect(response.status).toBe(401);
  });
});

describe("GET /activities", () => {
  it("возвращает только свои активности", async () => {
    const other = await createTestUser(app);
    await createActivity(user, { title: "Моя" });
    await createActivity(other, { title: "Чужая" });

    const response = await request(app)
      .get(url)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.activities[0].title).toBe("Моя");
  });

  it("фильтрует по статусу", async () => {
    const planned = await createActivity(user, { title: "Запланирована" });
    await createActivity(user, { title: "Отменена" });

    await prisma.activity.update({
      where: { id: planned.body.activity.id as string },
      data: { status: "CANCELLED" },
    });

    const response = await request(app)
      .get(`${url}?status=CANCELLED`)
      .set(...user.auth);

    expect(response.body.total).toBe(1);
    expect(response.body.activities[0].title).toBe("Запланирована");
  });

  it("принимает несколько статусов сразу", async () => {
    await createActivity(user, { title: "Первая" });
    await createActivity(user, { title: "Вторая" });

    const response = await request(app)
      .get(`${url}?status=PLANNED&status=COMPLETED`)
      .set(...user.auth);

    expect(response.body.total).toBe(2);
  });

  it("фильтрует по категории", async () => {
    const categoryId = await createCategory(user, "Отладка");
    await createActivity(user, { title: "С категорией", categoryId });
    await createActivity(user, { title: "Без категории" });

    const response = await request(app)
      .get(`${url}?categoryId=${categoryId}`)
      .set(...user.auth);

    expect(response.body.total).toBe(1);
    expect(response.body.activities[0].title).toBe("С категорией");
  });

  it("ищет по части заголовка без учёта регистра", async () => {
    await createActivity(user, { title: "Исправить Фильтр таблицы" });
    await createActivity(user, { title: "Другая задача" });

    const response = await request(app)
      .get(`${url}?search=фильтр`)
      .set(...user.auth);

    expect(response.body.total).toBe(1);
  });

  it("отдаёт страницу и общее количество", async () => {
    for (let index = 0; index < 5; index += 1) {
      await createActivity(user, { title: `Задача ${index}` });
    }

    const response = await request(app)
      .get(`${url}?limit=2&offset=0`)
      .set(...user.auth);

    expect(response.body.total).toBe(5);
    expect(response.body.activities).toHaveLength(2);
    expect(response.body.limit).toBe(2);
  });

  it("сортирует по заголовку", async () => {
    await createActivity(user, { title: "Бета" });
    await createActivity(user, { title: "Альфа" });

    const response = await request(app)
      .get(`${url}?sort=title&order=asc`)
      .set(...user.auth);

    expect(response.body.activities.map((a: { title: string }) => a.title)).toEqual([
      "Альфа",
      "Бета",
    ]);
  });

  it("отклоняет предел страницы больше допустимого", async () => {
    const response = await request(app)
      .get(`${url}?limit=1000`)
      .set(...user.auth);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /activities/:id", () => {
  it("возвращает свою активность", async () => {
    const created = await createActivity(user, { title: "Задача" });

    const response = await request(app)
      .get(`${url}/${created.body.activity.id}`)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.activity.title).toBe("Задача");
  });

  it("не отдаёт чужую активность", async () => {
    const other = await createTestUser(app);
    const created = await createActivity(other, { title: "Чужая" });

    const response = await request(app)
      .get(`${url}/${created.body.activity.id}`)
      .set(...user.auth);

    expect(response.status).toBe(404);
  });
});

describe("PATCH /activities/:id", () => {
  it("меняет заголовок", async () => {
    const created = await createActivity(user, { title: "Старое" });

    const response = await request(app)
      .patch(`${url}/${created.body.activity.id}`)
      .set(...user.auth)
      .send({ title: "Новое" });

    expect(response.status).toBe(200);
    expect(response.body.activity.title).toBe("Новое");
  });

  it("отвязывает категорию значением null", async () => {
    const categoryId = await createCategory(user, "Категория");
    const created = await createActivity(user, { title: "Задача", categoryId });

    const response = await request(app)
      .patch(`${url}/${created.body.activity.id}`)
      .set(...user.auth)
      .send({ categoryId: null });

    expect(response.status).toBe(200);
    expect(response.body.activity.categoryId).toBeNull();
    expect(response.body.activity.category).toBeNull();
  });

  it("не даёт изменить чужую активность", async () => {
    const other = await createTestUser(app);
    const created = await createActivity(other, { title: "Чужая" });

    const response = await request(app)
      .patch(`${url}/${created.body.activity.id}`)
      .set(...user.auth)
      .send({ title: "Захвачено" });

    expect(response.status).toBe(404);
  });

  it("отклоняет пустой запрос", async () => {
    const created = await createActivity(user, { title: "Задача" });

    const response = await request(app)
      .patch(`${url}/${created.body.activity.id}`)
      .set(...user.auth)
      .send({});

    expect(response.status).toBe(400);
  });
});

describe("DELETE /activities/:id", () => {
  it("удаляет активность вместе с сессиями и событиями", async () => {
    const created = await createActivity(user, { title: "На удаление" });
    const activityId = created.body.activity.id as string;

    await prisma.activitySession.create({
      data: { activityId, startedAt: new Date("2026-08-01T10:00:00Z") },
    });

    const response = await request(app)
      .delete(`${url}/${activityId}`)
      .set(...user.auth);

    expect(response.status).toBe(204);
    expect(await prisma.activitySession.count({ where: { activityId } })).toBe(0);
    expect(await prisma.activityEvent.count({ where: { activityId } })).toBe(0);
  });

  it("не даёт удалить чужую активность", async () => {
    const other = await createTestUser(app);
    const created = await createActivity(other, { title: "Чужая" });

    const response = await request(app)
      .delete(`${url}/${created.body.activity.id}`)
      .set(...user.auth);

    expect(response.status).toBe(404);
    expect(
      await prisma.activity.findUnique({ where: { id: created.body.activity.id as string } }),
    ).not.toBeNull();
  });
});

describe("активное время", () => {
  it("суммирует только закрытые сессии", async () => {
    const created = await createActivity(user, { title: "Задача" });
    const activityId = created.body.activity.id as string;

    await prisma.activitySession.createMany({
      data: [
        {
          activityId,
          startedAt: new Date("2026-08-01T10:00:00Z"),
          endedAt: new Date("2026-08-01T11:20:00Z"),
        },
        {
          activityId,
          startedAt: new Date("2026-08-01T13:15:00Z"),
          endedAt: new Date("2026-08-01T14:00:00Z"),
        },
        // Открытая сессия: её длительность ещё не является фактом.
        { activityId, startedAt: new Date("2026-08-01T16:30:00Z") },
      ],
    });

    const response = await request(app)
      .get(`${url}/${activityId}`)
      .set(...user.auth);

    // 80 минут + 45 минут = 125 минут = 7500 секунд
    expect(response.body.activity.activeSeconds).toBe(7500);
    expect(response.body.activity.hasOpenSession).toBe(true);
  });
});

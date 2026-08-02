import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, API_PREFIX } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { createTestUser, resetDatabase } from "../../test/helpers.js";
import type { TestUser } from "../../test/helpers.js";

const app = createApp();
const url = `${API_PREFIX}/analytics`;

let user: TestUser;

beforeEach(async () => {
  await resetDatabase();
  user = await createTestUser(app);
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

/** Готовая завершённая активность с заданными сессиями. */
async function seedActivity(options: {
  owner: TestUser;
  title: string;
  categoryId?: string;
  status?: "COMPLETED" | "IN_PROGRESS";
  completedAt?: string;
  sessions: [string, string | null][];
}): Promise<string> {
  const activity = await prisma.activity.create({
    data: {
      userId: options.owner.id,
      title: options.title,
      categoryId: options.categoryId ?? null,
      status: options.status ?? "COMPLETED",
      completedAt: options.completedAt ? new Date(options.completedAt) : null,
      sessions: {
        create: options.sessions.map(([start, end]) => ({
          startedAt: new Date(start),
          endedAt: end === null ? null : new Date(end),
        })),
      },
    },
  });

  return activity.id;
}

async function seedCategory(owner: TestUser, name: string): Promise<string> {
  const category = await prisma.category.create({ data: { userId: owner.id, name } });

  return category.id;
}

describe("GET /analytics/overview", () => {
  it("суммирует активное время и считает медиану завершённых", async () => {
    await seedActivity({
      owner: user,
      title: "Первая",
      completedAt: "2026-08-01T12:00:00Z",
      sessions: [["2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"]],
    });
    await seedActivity({
      owner: user,
      title: "Вторая",
      completedAt: "2026-08-02T12:00:00Z",
      sessions: [["2026-08-02T10:00:00Z", "2026-08-02T11:30:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/overview`)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.overview.totalActiveSeconds).toBe(3600 + 5400);
    expect(response.body.overview.completedCount).toBe(2);
    expect(response.body.overview.completedDuration.median).toBe(4500);
  });

  it("описывает выборку, по которой посчитан результат", async () => {
    await seedActivity({
      owner: user,
      title: "Задача",
      sessions: [["2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/overview`)
      .set(...user.auth);

    expect(response.body.period).toEqual({
      from: null,
      to: null,
      activityCount: 1,
      sessionCount: 1,
    });
  });

  it("сообщает об отсутствии данных вместо нулей", async () => {
    const response = await request(app)
      .get(`${url}/overview`)
      .set(...user.auth);

    expect(response.body.overview.completedDuration.median).toBeNull();
    expect(response.body.overview.completedDuration.mean).toBeNull();
    expect(response.body.period.activityCount).toBe(0);
  });

  it("ограничивает выборку периодом", async () => {
    await seedActivity({
      owner: user,
      title: "В периоде",
      sessions: [["2026-08-05T10:00:00Z", "2026-08-05T11:00:00Z"]],
    });
    await seedActivity({
      owner: user,
      title: "Вне периода",
      sessions: [["2026-07-01T10:00:00Z", "2026-07-01T11:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/overview?from=2026-08-01T00:00:00.000Z&to=2026-08-31T00:00:00.000Z`)
      .set(...user.auth);

    expect(response.body.overview.totalActiveSeconds).toBe(3600);
    expect(response.body.period.activityCount).toBe(1);
  });

  it("не учитывает данные другого пользователя", async () => {
    const other = await createTestUser(app);
    await seedActivity({
      owner: other,
      title: "Чужая",
      sessions: [["2026-08-01T10:00:00Z", "2026-08-01T15:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/overview`)
      .set(...user.auth);

    expect(response.body.overview.totalActiveSeconds).toBe(0);
  });

  it("не включает открытую сессию в активное время", async () => {
    await seedActivity({
      owner: user,
      title: "Идёт",
      status: "IN_PROGRESS",
      sessions: [["2026-08-01T10:00:00Z", null]],
    });

    const response = await request(app)
      .get(`${url}/overview`)
      .set(...user.auth);

    expect(response.body.overview.totalActiveSeconds).toBe(0);
  });

  it("отклоняет период, где начало позже конца", async () => {
    const response = await request(app)
      .get(`${url}/overview?from=2026-08-31T00:00:00.000Z&to=2026-08-01T00:00:00.000Z`)
      .set(...user.auth);

    expect(response.status).toBe(400);
  });

  it("требует аутентификации", async () => {
    expect((await request(app).get(`${url}/overview`)).status).toBe(401);
  });
});

describe("GET /analytics/categories", () => {
  it("группирует по категориям и сортирует по времени", async () => {
    const layout = await seedCategory(user, "Вёрстка");
    const debug = await seedCategory(user, "Отладка");

    await seedActivity({
      owner: user,
      title: "Вёрстка 1",
      categoryId: layout,
      sessions: [["2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"]],
    });
    await seedActivity({
      owner: user,
      title: "Отладка 1",
      categoryId: debug,
      sessions: [["2026-08-02T10:00:00Z", "2026-08-02T13:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/categories`)
      .set(...user.auth);

    expect(response.body.categories[0].categoryName).toBe("Отладка");
    expect(response.body.categories[0].totalActiveSeconds).toBe(10800);
    expect(response.body.categories[1].categoryName).toBe("Вёрстка");
  });

  it("выделяет активности без категории отдельной группой", async () => {
    await seedActivity({
      owner: user,
      title: "Без категории",
      sessions: [["2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/categories`)
      .set(...user.auth);

    expect(response.body.categories).toHaveLength(1);
    expect(response.body.categories[0].categoryId).toBeNull();
  });
});

describe("GET /analytics/trends", () => {
  it("складывает время по неделям", async () => {
    await seedActivity({
      owner: user,
      title: "Задача",
      sessions: [
        ["2026-08-03T10:00:00Z", "2026-08-03T11:00:00Z"],
        ["2026-08-05T10:00:00Z", "2026-08-05T10:30:00Z"],
        ["2026-08-10T10:00:00Z", "2026-08-10T12:00:00Z"],
      ],
    });

    const response = await request(app)
      .get(`${url}/trends`)
      .set(...user.auth);

    expect(response.body.weeks).toHaveLength(2);
    expect(response.body.weeks[0]).toMatchObject({
      weekStart: "2026-08-03",
      activeSeconds: 5400,
    });
    expect(response.body.weeks[1]).toMatchObject({
      weekStart: "2026-08-10",
      activeSeconds: 7200,
    });
  });

  it("не показывает недели другого пользователя", async () => {
    const other = await createTestUser(app);
    await seedActivity({
      owner: other,
      title: "Чужая",
      sessions: [["2026-08-03T10:00:00Z", "2026-08-03T11:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/trends`)
      .set(...user.auth);

    expect(response.body.weeks).toEqual([]);
  });
});

describe("GET /analytics/activities/:id", () => {
  it("возвращает статистику по сессиям активности", async () => {
    const id = await seedActivity({
      owner: user,
      title: "Задача",
      sessions: [
        ["2026-08-01T10:00:00Z", "2026-08-01T11:20:00Z"],
        ["2026-08-01T13:15:00Z", "2026-08-01T14:00:00Z"],
      ],
    });

    const response = await request(app)
      .get(`${url}/activities/${id}`)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.totalActiveSeconds).toBe(4800 + 2700);
    expect(response.body.sessionCount).toBe(2);
    expect(response.body.sessionDuration.median).toBe(3750);
    expect(response.body.firstSessionAt).toBe("2026-08-01T10:00:00.000Z");
    expect(response.body.lastSessionEndedAt).toBe("2026-08-01T14:00:00.000Z");
  });

  it("не отдаёт статистику чужой активности", async () => {
    const other = await createTestUser(app);
    const id = await seedActivity({
      owner: other,
      title: "Чужая",
      sessions: [["2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"]],
    });

    const response = await request(app)
      .get(`${url}/activities/${id}`)
      .set(...user.auth);

    expect(response.status).toBe(404);
  });

  it("честно отвечает по активности без сессий", async () => {
    const id = await seedActivity({ owner: user, title: "Пустая", sessions: [] });

    const response = await request(app)
      .get(`${url}/activities/${id}`)
      .set(...user.auth);

    expect(response.body.sessionCount).toBe(0);
    expect(response.body.sessionDuration.median).toBeNull();
    expect(response.body.firstSessionAt).toBeNull();
  });
});

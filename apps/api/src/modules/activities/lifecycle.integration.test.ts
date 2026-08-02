import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, API_PREFIX } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { createTestUser, resetDatabase } from "../../test/helpers.js";
import type { TestUser } from "../../test/helpers.js";

const app = createApp();
const url = `${API_PREFIX}/activities`;

let user: TestUser;

beforeEach(async () => {
  await resetDatabase();
  user = await createTestUser(app);
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

async function newActivity(owner: TestUser, title = "Задача"): Promise<string> {
  const response = await request(app)
    .post(url)
    .set(...owner.auth)
    .send({ title });

  return response.body.activity.id as string;
}

function action(owner: TestUser, id: string, name: string) {
  return request(app)
    .post(`${url}/${id}/${name}`)
    .set(...owner.auth);
}

async function eventTypes(activityId: string): Promise<string[]> {
  const events = await prisma.activityEvent.findMany({
    where: { activityId },
    orderBy: { occurredAt: "asc" },
  });

  return events.map((event) => event.type);
}

describe("POST /activities/:id/start", () => {
  it("переводит в IN_PROGRESS и открывает сессию", async () => {
    const id = await newActivity(user);

    const response = await action(user, id, "start");

    expect(response.status).toBe(200);
    expect(response.body.activity.status).toBe("IN_PROGRESS");
    expect(response.body.activity.hasOpenSession).toBe(true);
    expect(response.body.activity.startedAt).not.toBeNull();
  });

  it("записывает событие STARTED при первом запуске", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");

    expect(await eventTypes(id)).toEqual(["CREATED", "STARTED"]);
  });

  it("записывает RESUMED при повторном запуске", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");
    await action(user, id, "pause");
    await action(user, id, "start");

    expect(await eventTypes(id)).toEqual(["CREATED", "STARTED", "PAUSED", "RESUMED"]);
  });

  it("сохраняет первоначальный startedAt при возобновлении", async () => {
    const id = await newActivity(user);
    const first = await action(user, id, "start");
    await action(user, id, "pause");
    const second = await action(user, id, "start");

    expect(second.body.activity.startedAt).toBe(first.body.activity.startedAt);
  });

  it("запрещает вторую активную сессию у того же пользователя", async () => {
    const first = await newActivity(user, "Первая");
    const second = await newActivity(user, "Вторая");

    await action(user, first, "start");
    const response = await action(user, second, "start");

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("ACTIVE_SESSION_EXISTS");
    expect(response.body.error.details.activityTitle).toBe("Первая");
  });

  it("не мешает запуску у другого пользователя", async () => {
    const other = await createTestUser(app);
    await action(user, await newActivity(user), "start");

    const response = await action(other, await newActivity(other), "start");

    expect(response.status).toBe(200);
  });

  it("отклоняет запуск завершённой активности", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");
    await action(user, id, "complete");

    const response = await action(user, id, "start");

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INVALID_ACTIVITY_STATE");
  });

  it("отклоняет повторный запуск уже идущей активности", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");

    const response = await action(user, id, "start");

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INVALID_ACTIVITY_STATE");
  });

  it("не даёт запустить чужую активность", async () => {
    const other = await createTestUser(app);
    const foreign = await newActivity(other);

    const response = await action(user, foreign, "start");

    expect(response.status).toBe(404);
  });
});

describe("POST /activities/:id/pause", () => {
  it("закрывает сессию и переводит в PAUSED", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");

    const response = await action(user, id, "pause");

    expect(response.status).toBe(200);
    expect(response.body.activity.status).toBe("PAUSED");
    expect(response.body.activity.hasOpenSession).toBe(false);
  });

  it("освобождает возможность запустить другую активность", async () => {
    const first = await newActivity(user, "Первая");
    const second = await newActivity(user, "Вторая");

    await action(user, first, "start");
    await action(user, first, "pause");
    const response = await action(user, second, "start");

    expect(response.status).toBe(200);
  });

  it("отклоняет паузу для запланированной активности", async () => {
    const id = await newActivity(user);

    const response = await action(user, id, "pause");

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INVALID_ACTIVITY_STATE");
  });
});

describe("POST /activities/:id/complete", () => {
  it("завершает активность и проставляет completedAt", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");

    const response = await action(user, id, "complete");

    expect(response.status).toBe(200);
    expect(response.body.activity.status).toBe("COMPLETED");
    expect(response.body.activity.completedAt).not.toBeNull();
    expect(response.body.activity.hasOpenSession).toBe(false);
  });

  it("завершает активность на паузе без открытой сессии", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");
    await action(user, id, "pause");

    const response = await action(user, id, "complete");

    expect(response.status).toBe(200);
    expect(response.body.activity.status).toBe("COMPLETED");
  });

  it("отклоняет завершение запланированной активности", async () => {
    const response = await action(user, await newActivity(user), "complete");

    expect(response.status).toBe(409);
  });
});

describe("POST /activities/:id/cancel", () => {
  it("отменяет запланированную активность", async () => {
    const response = await action(user, await newActivity(user), "cancel");

    expect(response.status).toBe(200);
    expect(response.body.activity.status).toBe("CANCELLED");
  });

  it("не проставляет completedAt: отменённая активность не завершена", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");

    const response = await action(user, id, "cancel");

    expect(response.body.activity.completedAt).toBeNull();
  });

  it("закрывает открытую сессию", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");
    await action(user, id, "cancel");

    expect(await prisma.activitySession.count({ where: { activityId: id, endedAt: null } })).toBe(
      0,
    );
  });

  it("отклоняет отмену завершённой активности", async () => {
    const id = await newActivity(user);
    await action(user, id, "start");
    await action(user, id, "complete");

    const response = await action(user, id, "cancel");

    expect(response.status).toBe(409);
  });
});

describe("GET /activities/current", () => {
  it("возвращает null, когда ничего не запущено", async () => {
    const response = await request(app)
      .get(`${url}/current`)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.activity).toBeNull();
  });

  it("возвращает активность с открытой сессией", async () => {
    const id = await newActivity(user, "Идёт сейчас");
    await action(user, id, "start");

    const response = await request(app)
      .get(`${url}/current`)
      .set(...user.auth);

    expect(response.body.activity.id).toBe(id);
    expect(response.body.activity.title).toBe("Идёт сейчас");
  });

  it("не показывает активную задачу другого пользователя", async () => {
    const other = await createTestUser(app);
    await action(other, await newActivity(other), "start");

    const response = await request(app)
      .get(`${url}/current`)
      .set(...user.auth);

    expect(response.body.activity).toBeNull();
  });
});

describe("одновременные запуски", () => {
  it("при параллельных запросах открывается ровно одна сессия", async () => {
    const first = await newActivity(user, "Первая");
    const second = await newActivity(user, "Вторая");

    // Проверка §13.1 без блокировки прошла бы у обоих запросов: оба увидели бы
    // отсутствие открытой сессии до того, как любой из них её создал.
    const results = await Promise.allSettled([
      action(user, first, "start"),
      action(user, second, "start"),
    ]);

    const statuses = results.map((result) =>
      result.status === "fulfilled" ? result.value.status : 500,
    );

    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(await prisma.activitySession.count({ where: { endedAt: null } })).toBe(1);
  });
});

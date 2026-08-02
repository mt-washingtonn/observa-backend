import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, API_PREFIX } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { createTestUser, resetDatabase } from "../../test/helpers.js";
import type { TestUser } from "../../test/helpers.js";

const app = createApp();
const activitiesUrl = `${API_PREFIX}/activities`;
const sessionsUrl = `${API_PREFIX}/sessions`;

let user: TestUser;
let activityId: string;

beforeEach(async () => {
  await resetDatabase();
  user = await createTestUser(app);

  const created = await request(app)
    .post(activitiesUrl)
    .set(...user.auth)
    .send({ title: "Задача" });

  activityId = created.body.activity.id as string;
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

async function addSession(target: string, start: string, end: string | null): Promise<string> {
  const session = await prisma.activitySession.create({
    data: {
      activityId: target,
      startedAt: new Date(start),
      endedAt: end === null ? null : new Date(end),
    },
  });

  return session.id;
}

describe("GET /activities/:id/sessions", () => {
  it("возвращает сессии по возрастанию времени начала", async () => {
    await addSession(activityId, "2026-08-01T13:00:00Z", "2026-08-01T14:00:00Z");
    await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .get(`${activitiesUrl}/${activityId}/sessions`)
      .set(...user.auth);

    expect(response.status).toBe(200);
    expect(response.body.sessions).toHaveLength(2);
    expect(response.body.sessions[0].startedAt).toBe("2026-08-01T10:00:00.000Z");
  });

  it("считает длительность каждой сессии", async () => {
    await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:20:00Z");

    const response = await request(app)
      .get(`${activitiesUrl}/${activityId}/sessions`)
      .set(...user.auth);

    expect(response.body.sessions[0].durationSeconds).toBe(4800);
  });

  it("не отдаёт сессии чужой активности", async () => {
    const other = await createTestUser(app);
    const foreign = await request(app)
      .post(activitiesUrl)
      .set(...other.auth)
      .send({ title: "Чужая" });

    const response = await request(app)
      .get(`${activitiesUrl}/${foreign.body.activity.id}/sessions`)
      .set(...user.auth);

    expect(response.status).toBe(404);
  });
});

describe("PATCH /sessions/:id", () => {
  it("сдвигает границы сессии", async () => {
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T12:00:00.000Z" });

    expect(response.status).toBe(200);
    expect(response.body.session.endedAt).toBe("2026-08-01T12:00:00.000Z");
    expect(response.body.session.durationSeconds).toBe(7200);
  });

  it("записывает событие SESSION_EDITED с прежними значениями", async () => {
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T12:00:00.000Z" });

    const event = await prisma.activityEvent.findFirst({
      where: { activityId, type: "SESSION_EDITED" },
    });

    expect(event).not.toBeNull();
    expect(event?.metadata).toMatchObject({
      before: { endedAt: "2026-08-01T11:00:00.000Z" },
      after: { endedAt: "2026-08-01T12:00:00.000Z" },
    });
  });

  it("отклоняет конец раньше начала", async () => {
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T09:00:00.000Z" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("отклоняет нулевую длительность", async () => {
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T10:00:00.000Z" });

    expect(response.status).toBe(400);
  });

  it("отклоняет пересечение с другой сессией той же активности", async () => {
    await addSession(activityId, "2026-08-01T13:00:00Z", "2026-08-01T14:00:00Z");
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T13:30:00.000Z" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("SESSION_OVERLAP");
  });

  it("отклоняет пересечение с сессией другой активности того же пользователя", async () => {
    const another = await request(app)
      .post(activitiesUrl)
      .set(...user.auth)
      .send({ title: "Вторая задача" });

    await addSession(
      another.body.activity.id as string,
      "2026-08-01T13:00:00Z",
      "2026-08-01T14:00:00Z",
    );
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T13:30:00.000Z" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("SESSION_OVERLAP");
  });

  it("допускает касание границами", async () => {
    await addSession(activityId, "2026-08-01T11:00:00Z", "2026-08-01T12:00:00Z");
    const id = await addSession(activityId, "2026-08-01T09:00:00Z", "2026-08-01T10:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T11:00:00.000Z" });

    expect(response.status).toBe(200);
  });

  it("не мешает пересечению с сессией другого пользователя", async () => {
    const other = await createTestUser(app);
    const foreign = await request(app)
      .post(activitiesUrl)
      .set(...other.auth)
      .send({ title: "Чужая" });

    await addSession(
      foreign.body.activity.id as string,
      "2026-08-01T13:00:00Z",
      "2026-08-01T14:00:00Z",
    );
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T13:30:00.000Z" });

    expect(response.status).toBe(200);
  });

  it("запрещает открыть вторую сессию через редактирование", async () => {
    await addSession(activityId, "2026-08-05T10:00:00Z", null);
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: null });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("ACTIVE_SESSION_EXISTS");
  });

  it("не даёт изменить чужую сессию", async () => {
    const other = await createTestUser(app);
    const foreign = await request(app)
      .post(activitiesUrl)
      .set(...other.auth)
      .send({ title: "Чужая" });
    const id = await addSession(
      foreign.body.activity.id as string,
      "2026-08-01T10:00:00Z",
      "2026-08-01T11:00:00Z",
    );

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "2026-08-01T12:00:00.000Z" });

    expect(response.status).toBe(404);
  });

  it("отклоняет дату не в формате ISO 8601", async () => {
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .patch(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .send({ endedAt: "01.08.2026 12:00" });

    expect(response.status).toBe(400);
  });
});

describe("DELETE /sessions/:id", () => {
  it("удаляет сессию и оставляет запись в журнале", async () => {
    const id = await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");

    const response = await request(app)
      .delete(`${sessionsUrl}/${id}`)
      .set(...user.auth);

    expect(response.status).toBe(204);
    expect(await prisma.activitySession.findUnique({ where: { id } })).toBeNull();

    const event = await prisma.activityEvent.findFirst({
      where: { activityId, type: "SESSION_EDITED" },
    });

    expect(event?.metadata).toMatchObject({ deleted: true });
  });

  it("уменьшает активное время активности", async () => {
    await addSession(activityId, "2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");
    const id = await addSession(activityId, "2026-08-01T13:00:00Z", "2026-08-01T14:00:00Z");

    await request(app)
      .delete(`${sessionsUrl}/${id}`)
      .set(...user.auth)
      .expect(204);

    const response = await request(app)
      .get(`${activitiesUrl}/${activityId}`)
      .set(...user.auth);

    expect(response.body.activity.activeSeconds).toBe(3600);
  });

  it("не даёт удалить чужую сессию", async () => {
    const other = await createTestUser(app);
    const foreign = await request(app)
      .post(activitiesUrl)
      .set(...other.auth)
      .send({ title: "Чужая" });
    const id = await addSession(
      foreign.body.activity.id as string,
      "2026-08-01T10:00:00Z",
      "2026-08-01T11:00:00Z",
    );

    const response = await request(app)
      .delete(`${sessionsUrl}/${id}`)
      .set(...user.auth);

    expect(response.status).toBe(404);
    expect(await prisma.activitySession.findUnique({ where: { id } })).not.toBeNull();
  });
});

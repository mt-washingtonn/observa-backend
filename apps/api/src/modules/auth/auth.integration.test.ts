import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, API_PREFIX } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { signAccessToken } from "../../lib/jwt.js";

const app = createApp();
const authUrl = `${API_PREFIX}/auth`;

const VALID = { email: "user@observa.test", password: "correct-password" };

beforeEach(async () => {
  // Тесты идут по отдельной базе observa_test — см. config/env.ts, где запуск
  // с рабочей базой при NODE_ENV=test прерывается.
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma.user.deleteMany();
  await prisma.$disconnect();
});

describe("POST /auth/register", () => {
  it("создаёт пользователя и возвращает токен", async () => {
    const response = await request(app).post(`${authUrl}/register`).send(VALID);

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe(VALID.email);
    expect(response.body.user.id).toEqual(expect.any(String));
    expect(response.body.token).toEqual(expect.any(String));
  });

  it("никогда не отдаёт passwordHash", async () => {
    const response = await request(app).post(`${authUrl}/register`).send(VALID);

    expect(response.body.user).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain(VALID.password);
  });

  it("хранит пароль только в виде хеша", async () => {
    await request(app).post(`${authUrl}/register`).send(VALID);

    const stored = await prisma.user.findUnique({ where: { email: VALID.email } });

    expect(stored?.passwordHash).toBeDefined();
    expect(stored?.passwordHash).not.toBe(VALID.password);
  });

  it("отклоняет повторную регистрацию того же email кодом CONFLICT", async () => {
    await request(app).post(`${authUrl}/register`).send(VALID);
    const response = await request(app).post(`${authUrl}/register`).send(VALID);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
  });

  it("считает email без учёта регистра", async () => {
    await request(app).post(`${authUrl}/register`).send(VALID);
    const response = await request(app)
      .post(`${authUrl}/register`)
      .send({ ...VALID, email: "User@Observa.TEST" });

    expect(response.status).toBe(409);
  });

  it("отклоняет короткий пароль кодом VALIDATION_ERROR", async () => {
    const response = await request(app)
      .post(`${authUrl}/register`)
      .send({ email: VALID.email, password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("отклоняет некорректный email", async () => {
    const response = await request(app)
      .post(`${authUrl}/register`)
      .send({ email: "not-an-email", password: VALID.password });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /auth/login", () => {
  beforeEach(async () => {
    await request(app).post(`${authUrl}/register`).send(VALID);
  });

  it("пускает с верными данными", async () => {
    const response = await request(app).post(`${authUrl}/login`).send(VALID);

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
  });

  it("отклоняет неверный пароль", async () => {
    const response = await request(app)
      .post(`${authUrl}/login`)
      .send({ ...VALID, password: "wrong-password" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("не даёт отличить несуществующий email от неверного пароля", async () => {
    const unknownEmail = await request(app)
      .post(`${authUrl}/login`)
      .send({ email: "nobody@observa.test", password: VALID.password });
    const wrongPassword = await request(app)
      .post(`${authUrl}/login`)
      .send({ ...VALID, password: "wrong-password" });

    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(unknownEmail.body.error.message).toBe(wrongPassword.body.error.message);
  });
});

describe("GET /auth/me", () => {
  async function registerAndGetToken(email: string): Promise<{ token: string; id: string }> {
    const response = await request(app)
      .post(`${authUrl}/register`)
      .send({ email, password: VALID.password });

    return { token: response.body.token as string, id: response.body.user.id as string };
  }

  it("возвращает текущего пользователя по токену", async () => {
    const { token, id } = await registerAndGetToken(VALID.email);

    const response = await request(app)
      .get(`${authUrl}/me`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(id);
    expect(response.body.user).not.toHaveProperty("passwordHash");
  });

  it("отклоняет запрос без заголовка Authorization", async () => {
    const response = await request(app).get(`${authUrl}/me`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("отклоняет подделанный токен", async () => {
    const response = await request(app)
      .get(`${authUrl}/me`)
      .set("Authorization", "Bearer forged.token.value");

    expect(response.status).toBe(401);
  });

  it("отклоняет токен пользователя, которого больше нет", async () => {
    const { token, id } = await registerAndGetToken(VALID.email);
    await prisma.user.delete({ where: { id } });

    const response = await request(app)
      .get(`${authUrl}/me`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
  });

  it("отдаёт данные владельца токена, а не другого пользователя", async () => {
    const owner = await registerAndGetToken("owner@observa.test");
    const stranger = await registerAndGetToken("stranger@observa.test");

    const response = await request(app)
      .get(`${authUrl}/me`)
      .set("Authorization", `Bearer ${stranger.token}`);

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(stranger.id);
    expect(response.body.user.id).not.toBe(owner.id);
    expect(response.body.user.email).toBe("stranger@observa.test");
  });

  it("отклоняет токен, подписанный для несуществующего идентификатора", async () => {
    const response = await request(app)
      .get(`${authUrl}/me`)
      .set("Authorization", `Bearer ${signAccessToken("00000000-0000-0000-0000-000000000000")}`);

    expect(response.status).toBe(401);
  });
});

describe("ограничение числа попыток", () => {
  it("отвечает 429 после исчерпания лимита", async () => {
    // Отдельное приложение с низким пределом: основной набор тестов делает
    // десятки запросов и не должен упираться в лимит.
    const limitedApp = createApp({ authRateLimitMax: 2 });
    const attempt = () =>
      request(limitedApp)
        .post(`${authUrl}/login`)
        .send({ email: "nobody@observa.test", password: VALID.password });

    await attempt();
    await attempt();
    const blocked = await attempt();

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
  });
});

describe("формат ошибок", () => {
  it("возвращает NOT_FOUND в формате §17 для неизвестного маршрута", async () => {
    const response = await request(app).get(`${API_PREFIX}/does-not-exist`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("не раскрывает stack trace", async () => {
    const response = await request(app).get(`${API_PREFIX}/does-not-exist`);

    expect(JSON.stringify(response.body)).not.toContain("at ");
  });
});

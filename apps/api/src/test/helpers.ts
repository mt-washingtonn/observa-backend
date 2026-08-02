import request from "supertest";
import type { Express } from "express";
import { API_PREFIX } from "../app.js";
import { prisma } from "../lib/prisma.js";

export interface TestUser {
  id: string;
  email: string;
  token: string;
  /** Готовый заголовок: `.set(...user.auth)` короче, чем собирать его в каждом тесте. */
  auth: [string, string];
}

let counter = 0;

/**
 * Регистрирует нового пользователя через публичный API.
 *
 * Пользователи создаются именно запросом, а не через Prisma: тест владения
 * данными должен опираться на тот же путь, которым идёт настоящий клиент.
 */
export async function createTestUser(app: Express): Promise<TestUser> {
  counter += 1;
  const email = `user-${counter}-${Date.now()}@observa.test`;

  const response = await request(app)
    .post(`${API_PREFIX}/auth/register`)
    .send({ email, password: "test-password-123" });

  if (response.status !== 201) {
    throw new Error(`Не удалось создать тестового пользователя: ${response.status}`);
  }

  const token = response.body.token as string;

  return {
    id: response.body.user.id as string,
    email,
    token,
    auth: ["Authorization", `Bearer ${token}`],
  };
}

/** Полностью очищает базу. Каскады удаляют всё, что связано с пользователями. */
export async function resetDatabase(): Promise<void> {
  await prisma.user.deleteMany();
}

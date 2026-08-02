import express from "express";
import type { Express } from "express";
import helmet from "helmet";
import cors from "cors";
import { BODY_LIMIT, CORS_ORIGIN } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createCategoryRouter } from "./modules/categories/category.routes.js";
import { createActivityRouter } from "./modules/activities/activity.routes.js";
import { createSessionRouter } from "./modules/sessions/session.routes.js";
import { createAnalyticsRouter } from "./modules/analytics/analytics.routes.js";

export const API_PREFIX = "/api/v1";

export interface AppOptions {
  /** Предел попыток входа и регистрации. По умолчанию берётся из конфигурации. */
  authRateLimitMax?: number;
}

/**
 * Сборка приложения без запуска сервера.
 *
 * Тесты поднимают его напрямую через supertest, поэтому `listen` вынесен в
 * server.ts.
 */
export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: BODY_LIMIT }));

  // Проверка живости не требует авторизации и не обращается к базе: она отвечает
  // на вопрос «процесс отвечает», а не «система исправна».
  app.get(`${API_PREFIX}/health`, (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use(`${API_PREFIX}/auth`, createAuthRouter(options.authRateLimitMax));
  app.use(`${API_PREFIX}/categories`, createCategoryRouter());
  app.use(`${API_PREFIX}/activities`, createActivityRouter());
  app.use(`${API_PREFIX}/sessions`, createSessionRouter());
  app.use(`${API_PREFIX}/analytics`, createAnalyticsRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

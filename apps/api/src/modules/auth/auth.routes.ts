import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { ApiErrorBody } from "@observa/shared";
import { AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS } from "../../config/env.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";
import * as authController from "./auth.controller.js";

/**
 * Роутер аутентификации.
 *
 * Предел попыток передаётся параметром, а не берётся из модуля напрямую, чтобы
 * тест мог поднять приложение с низким лимитом и проверить ответ 429.
 */
export function createAuthRouter(rateLimitMax: number = AUTH_RATE_LIMIT_MAX): Router {
  // Подбор пароля и массовая регистрация — единственные операции этапа, где
  // клиент выигрывает от большого числа попыток (§21).
  const authRateLimit = rateLimit({
    windowMs: AUTH_RATE_LIMIT_WINDOW_MS,
    limit: rateLimitMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res) => {
      const body: ApiErrorBody = {
        error: {
          code: "RATE_LIMITED",
          message: "Too many attempts, please try again later",
          details: null,
        },
      };

      res.status(429).json(body);
    },
  });

  const router = Router();

  router.post("/register", authRateLimit, validateBody(registerSchema), authController.register);
  router.post("/login", authRateLimit, validateBody(loginSchema), authController.login);
  router.get("/me", authenticate, authController.me);

  return router;
}

import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/app-error.js";
import { verifyAccessToken } from "../lib/jwt.js";

const BEARER_PREFIX = "Bearer ";

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.get("authorization");

  if (!header || !header.startsWith(BEARER_PREFIX)) {
    next(AppError.unauthorized("Authorization header with Bearer token is required"));

    return;
  }

  const token = header.slice(BEARER_PREFIX.length).trim();

  if (token.length === 0) {
    next(AppError.unauthorized("Authorization header with Bearer token is required"));

    return;
  }

  try {
    const payload = verifyAccessToken(token);

    req.auth = { userId: payload.sub };
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Идентификатор текущего пользователя.
 *
 * Отдельная функция нужна, чтобы контроллеры не проверяли `req.auth` на
 * undefined: если маршрут защищён `authenticate`, значение уже есть, а если нет —
 * это ошибка сборки приложения, а не запроса.
 */
export function requireUserId(req: Request): string {
  const userId = req.auth?.userId;

  if (!userId) {
    throw new Error("requireUserId вызван на маршруте без middleware authenticate");
  }

  return userId;
}

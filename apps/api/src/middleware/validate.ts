import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "../errors/app-error.js";

/**
 * Проверяет тело запроса схемой Zod и заменяет его результатом разбора.
 *
 * После этого контроллер работает с уже приведёнными значениями (обрезанные
 * пробелы, email в нижнем регистре), а не с сырым вводом.
 */
export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(result.error);

      return;
    }

    req.body = result.data;
    next();
  };
}

/**
 * Проверяет параметры пути.
 *
 * В отличие от тела запроса, `req.params` не заменяется: в Express 5 это
 * вычисляемое свойство маршрутизатора. Схема здесь только отсеивает некорректные
 * значения — например, идентификатор, который не является UUID.
 */
export function validateParams<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      next(result.error);

      return;
    }

    next();
  };
}

/** Читает параметр пути, уже проверенный `validateParams`. */
export function requireParam(req: Request, name: string): string {
  const value = req.params[name];

  if (typeof value !== "string" || value.length === 0) {
    throw AppError.validation(`Path parameter ${name} is required`);
  }

  return value;
}

import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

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

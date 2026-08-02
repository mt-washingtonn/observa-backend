import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@observa/shared";
import { AppError } from "../errors/app-error.js";
import { IS_PRODUCTION } from "../config/env.js";

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    return AppError.validation(
      "Request validation failed",
      error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // P2002 — нарушение уникального ограничения, P2025 — запись не найдена.
    // Остальные коды Prisma наружу не выпускаем: они раскрывают структуру базы.
    if (error.code === "P2002") {
      return AppError.conflict("Resource already exists");
    }

    if (error.code === "P2025") {
      return AppError.notFound();
    }
  }

  return new AppError("INTERNAL_ERROR", 500, "Internal server error");
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  // Express распознаёт обработчик ошибок по числу аргументов, поэтому next
  // обязателен, даже когда не используется.
  _next: NextFunction,
): void {
  const appError = toAppError(error);

  if (appError.httpStatus >= 500) {
    // Тела запроса в логе нет намеренно: там пароли и токены (§21).
    console.error(
      `[${req.method} ${req.path}] ${appError.code}:`,
      error instanceof Error ? error.stack : error,
    );
  }

  const body: ApiErrorBody = {
    error: {
      code: appError.code,
      message: appError.message,
      details: IS_PRODUCTION && appError.httpStatus >= 500 ? null : appError.details,
    },
  };

  res.status(appError.httpStatus).json(body);
}

export function notFoundHandler(req: Request, res: Response): void {
  const body: ApiErrorBody = {
    error: {
      code: "NOT_FOUND",
      message: `Route ${req.method} ${req.path} not found`,
      details: null,
    },
  };

  res.status(404).json(body);
}

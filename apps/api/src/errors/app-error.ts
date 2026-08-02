import type { ErrorCode } from "@observa/shared";

/**
 * Ошибка, которую можно безопасно показать клиенту.
 *
 * Всё, что не является AppError, обработчик ошибок считает внутренним сбоем и
 * заменяет на INTERNAL_ERROR без подробностей (§17): текст исключения может
 * содержать детали базы данных.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly details: unknown;

  constructor(code: ErrorCode, httpStatus: number, message: string, details: unknown = null) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }

  static validation(message: string, details: unknown = null): AppError {
    return new AppError("VALIDATION_ERROR", 400, message, details);
  }

  static unauthorized(message = "Authentication required"): AppError {
    return new AppError("UNAUTHORIZED", 401, message);
  }

  static forbidden(message = "Access to this resource is denied"): AppError {
    return new AppError("FORBIDDEN", 403, message);
  }

  static notFound(message = "Resource not found"): AppError {
    return new AppError("NOT_FOUND", 404, message);
  }

  static conflict(message: string): AppError {
    return new AppError("CONFLICT", 409, message);
  }
}

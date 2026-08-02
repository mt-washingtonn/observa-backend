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

  /** Нарушение §13.1: у пользователя уже есть сессия с `endedAt = null`. */
  static activeSessionExists(message: string, details: unknown = null): AppError {
    return new AppError("ACTIVE_SESSION_EXISTS", 409, message, details);
  }

  /** Переход, отсутствующий в таблице допустимых переходов §12. */
  static invalidActivityState(message: string, details: unknown = null): AppError {
    return new AppError("INVALID_ACTIVITY_STATE", 409, message, details);
  }

  /** Пересечение рабочих сессий по времени (§13.5). */
  static sessionOverlap(message: string, details: unknown = null): AppError {
    return new AppError("SESSION_OVERLAP", 409, message, details);
  }
}

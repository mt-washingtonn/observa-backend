import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { JWT_EXPIRES_IN, JWT_SECRET } from "../config/env.js";
import { AppError } from "../errors/app-error.js";

export interface AccessTokenPayload {
  /** Идентификатор пользователя. Иных данных в токен не кладём (§21). */
  sub: string;
}

export function signAccessToken(userId: string): string {
  // @types/jsonwebtoken сужает expiresIn до литеральных шаблонов пакета `ms`,
  // поэтому значение из переменной окружения приходится приводить явно.
  const options: SignOptions = {
    expiresIn: JWT_EXPIRES_IN as NonNullable<SignOptions["expiresIn"]>,
  };

  return jwt.sign({ sub: userId }, JWT_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    // Причину не раскрываем: истёк токен или подделана подпись — для клиента
    // это одинаковый результат.
    throw AppError.unauthorized("Invalid or expired token");
  }

  if (typeof decoded !== "object" || decoded === null) {
    throw AppError.unauthorized("Invalid or expired token");
  }

  const { sub } = decoded as Record<string, unknown>;

  if (typeof sub !== "string" || sub.length === 0) {
    throw AppError.unauthorized("Invalid or expired token");
  }

  return { sub };
}

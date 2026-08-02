import type { User } from "@prisma/client";

export interface UserDto {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthResultDto {
  user: UserDto;
  token: string;
}

/**
 * Публичное представление пользователя.
 *
 * Поля перечислены явно, а не через исключение лишних: при добавлении колонки в
 * модель новый атрибут не утечёт в ответ сам по себе (§15, §21).
 */
export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}

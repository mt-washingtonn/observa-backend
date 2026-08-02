import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { fakeVerifyPassword, hashPassword, verifyPassword } from "../../lib/password.js";
import { signAccessToken } from "../../lib/jwt.js";
import { toUserDto } from "./auth.dto.js";
import type { AuthResultDto, UserDto } from "./auth.dto.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

export async function register(input: RegisterInput): Promise<AuthResultDto> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });

  if (existing) {
    throw AppError.conflict("Email is already registered");
  }

  const passwordHash = await hashPassword(input.password);

  const user = await prisma.user.create({
    data: { email: input.email, passwordHash },
  });

  return { user: toUserDto(user), token: signAccessToken(user.id) };
}

export async function login(input: LoginInput): Promise<AuthResultDto> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Несуществующий email и неверный пароль дают один и тот же ответ: иначе
  // форма входа превращается в способ проверить, зарегистрирован ли адрес.
  const passwordMatches = user
    ? await verifyPassword(input.password, user.passwordHash)
    : await fakeVerifyPassword(input.password);

  if (!user || !passwordMatches) {
    throw AppError.unauthorized("Invalid email or password");
  }

  return { user: toUserDto(user), token: signAccessToken(user.id) };
}

export async function getCurrentUser(userId: string): Promise<UserDto> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  // Токен подписан корректно, но пользователя больше нет — например, удалён.
  if (!user) {
    throw AppError.unauthorized("Invalid or expired token");
  }

  return toUserDto(user);
}

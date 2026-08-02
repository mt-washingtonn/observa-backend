import { z } from "zod";

// Email приводится к нижнему регистру до записи: уникальность в базе
// чувствительна к регистру, иначе Ivan@mail.com и ivan@mail.com станут разными
// пользователями.
const email = z.string().trim().toLowerCase().email("Invalid email address").max(255);

const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

export const registerSchema = z.object({
  email,
  password,
});

export const loginSchema = z.object({
  email,
  // На входе длину не ограничиваем снизу: правило о минимуме относится к
  // созданию пароля, а не к попытке входа.
  password: z.string().min(1, "Password is required").max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

import { z } from "zod";

// Длины соответствуют ограничениям колонок в schema.prisma: VarChar(100) и
// VarChar(1000). Иначе слишком длинное значение отклонялось бы базой, а не
// валидацией, и клиент получил бы INTERNAL_ERROR вместо понятного ответа.
const name = z
  .string()
  .trim()
  .min(1, "Name must not be empty")
  .max(100, "Name must be at most 100 characters");

const description = z
  .string()
  .trim()
  .max(1000, "Description must be at most 1000 characters")
  .nullable();

export const idParamSchema = z.object({
  id: z.string().uuid("Invalid identifier"),
});

export const createCategorySchema = z.object({
  name,
  description: description.optional(),
});

export const updateCategorySchema = z
  .object({
    name: name.optional(),
    description: description.optional(),
  })
  // Пустой PATCH означал бы запрос без намерения: молча отвечать 200 на него
  // хуже, чем сказать клиенту, что он ничего не передал.
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

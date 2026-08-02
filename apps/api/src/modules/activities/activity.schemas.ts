import { z } from "zod";
import { ACTIVITY_STATUSES } from "@observa/domain";

// Ограничения повторяют schema.prisma: VarChar(200) для title, Text для описания.
const title = z
  .string()
  .trim()
  .min(1, "Title must not be empty")
  .max(200, "Title must be at most 200 characters");

const description = z.string().trim().max(10000).nullable();

const categoryId = z.string().uuid("Invalid category identifier").nullable();

export const idParamSchema = z.object({
  id: z.string().uuid("Invalid identifier"),
});

export const createActivitySchema = z.object({
  title,
  description: description.optional(),
  categoryId: categoryId.optional(),
});

export const updateActivitySchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    categoryId: categoryId.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

/**
 * Параметры списка.
 *
 * Статус можно указать несколько раз (`?status=PLANNED&status=PAUSED`), поэтому
 * значение приводится к массиву: Express отдаёт строку для одного вхождения и
 * массив для нескольких.
 */
export const listActivitiesSchema = z.object({
  status: z
    .union([z.enum(ACTIVITY_STATUSES), z.array(z.enum(ACTIVITY_STATUSES))])
    .optional()
    .transform((value) => (value === undefined ? undefined : [value].flat())),
  categoryId: z.string().uuid("Invalid category identifier").optional(),
  search: z.string().trim().min(1).max(200).optional(),
  // Предел страницы ограничен сверху: без него один запрос мог бы выгрузить всю
  // историю пользователя.
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  sort: z.enum(["createdAt", "title", "startedAt", "completedAt"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateActivityInput = z.infer<typeof createActivitySchema>;
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>;
export type ListActivitiesQuery = z.infer<typeof listActivitiesSchema>;

import { z } from "zod";

export const idParamSchema = z.object({
  id: z.string().uuid("Invalid identifier"),
});

// §20: все даты приходят в ISO 8601 UTC. Строка разбирается в Date один раз
// здесь, чтобы дальше по коду не было смешения строк и объектов времени.
const isoDate = z
  .string()
  .datetime({ offset: true, message: "Expected ISO 8601 date-time" })
  .transform((value) => new Date(value));

export const updateSessionSchema = z
  .object({
    startedAt: isoDate.optional(),
    endedAt: isoDate.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;

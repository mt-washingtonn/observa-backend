import { z } from "zod";

const isoDate = z
  .string()
  .datetime({ offset: true, message: "Expected ISO 8601 date-time" })
  .transform((value) => new Date(value));

/**
 * Период анализа.
 *
 * Границы необязательны: без них берётся вся история. Период всегда возвращается
 * в ответе — §7.5 требует, чтобы пользователь видел, по каким данным посчитан
 * результат.
 */
export const periodSchema = z
  .object({
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from.getTime() < value.to.getTime(), {
    message: "from must be earlier than to",
  });

export const idParamSchema = z.object({
  id: z.string().uuid("Invalid identifier"),
});

export type PeriodQuery = z.infer<typeof periodSchema>;

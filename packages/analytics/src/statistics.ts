/**
 * Базовые статистики Metricum.
 *
 * Функции чистые и не зависят от Express, Prisma, Vue и PostgreSQL (§18).
 * Пустая выборка даёт `null`, а не 0: отсутствие данных и нулевое значение —
 * разные утверждения (§7.4).
 */

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return sum(values) / values.length;
}

/**
 * Медиана — обязательная метрика (§18).
 *
 * Среднее искажается выбросами: одна задача, растянутая на неделю, сдвигает его
 * так, что оно перестаёт описывать типичный случай.
 */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle]!;
  }

  return (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function min(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.min(...values);
}

export function max(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

export interface Summary {
  count: number;
  total: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
}

/** Полный набор статистик по одной выборке. */
export function summarize(values: readonly number[]): Summary {
  return {
    count: values.length,
    total: sum(values),
    mean: mean(values),
    median: median(values),
    min: min(values),
    max: max(values),
  };
}

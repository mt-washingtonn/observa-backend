/**
 * Отрезок работы во времени.
 *
 * `endedAt = null` означает незакрытую сессию: работа продолжается, и конец
 * ещё не наступил.
 */
export interface TimeInterval {
  startedAt: Date;
  endedAt: Date | null;
}

/** Открытая сессия не имеет конца, поэтому считается длящейся бесконечно. */
function endOf(interval: TimeInterval): number {
  return interval.endedAt === null ? Number.POSITIVE_INFINITY : interval.endedAt.getTime();
}

/**
 * Пересекаются ли два отрезка.
 *
 * Касание границами пересечением не считается: сессия 10:00–11:00 и сессия
 * 11:00–12:00 описывают непрерывную работу без наложения.
 */
export function intervalsOverlap(first: TimeInterval, second: TimeInterval): boolean {
  return first.startedAt.getTime() < endOf(second) && second.startedAt.getTime() < endOf(first);
}

/** Первый отрезок из `others`, пересекающийся с `candidate`, или undefined. */
export function findOverlapping<T extends TimeInterval>(
  candidate: TimeInterval,
  others: readonly T[],
): T | undefined {
  return others.find((other) => intervalsOverlap(candidate, other));
}

/**
 * Длительность отрезка в секундах.
 *
 * Открытая сессия даёт 0: её длительность ещё не является фактом и не должна
 * попадать в метрики (§7.1).
 */
export function intervalSeconds(interval: TimeInterval): number {
  if (interval.endedAt === null) {
    return 0;
  }

  return Math.max(
    0,
    Math.floor((interval.endedAt.getTime() - interval.startedAt.getTime()) / 1000),
  );
}

/** Сумма длительностей закрытых отрезков в секундах. */
export function totalSeconds(intervals: readonly TimeInterval[]): number {
  return intervals.reduce((sum, interval) => sum + intervalSeconds(interval), 0);
}

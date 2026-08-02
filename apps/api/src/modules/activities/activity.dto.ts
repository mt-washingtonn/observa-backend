import type { Activity, ActivitySession, Category } from "@prisma/client";
import { toCategoryDto } from "../categories/category.dto.js";
import type { CategoryDto } from "../categories/category.dto.js";

export interface ActivityDto {
  id: string;
  title: string;
  description: string | null;
  status: string;
  source: string;
  categoryId: string | null;
  category: CategoryDto | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Сумма длительностей завершённых сессий в секундах.
   *
   * Значение вычисляется, а не хранится (ADR-004). Открытая сессия в сумму не
   * входит: её длительность ещё не является фактом.
   */
  activeSeconds: number;
  hasOpenSession: boolean;
}

type ActivityWithRelations = Activity & {
  category: Category | null;
  sessions: ActivitySession[];
};

/** Сумма закрытых сессий в секундах. Открытая сессия не учитывается. */
export function sumClosedSessionsSeconds(sessions: ActivitySession[]): number {
  return sessions.reduce((total, session) => {
    if (session.endedAt === null) {
      return total;
    }

    return total + Math.floor((session.endedAt.getTime() - session.startedAt.getTime()) / 1000);
  }, 0);
}

export function toActivityDto(activity: ActivityWithRelations): ActivityDto {
  return {
    id: activity.id,
    title: activity.title,
    description: activity.description,
    status: activity.status,
    source: activity.source,
    categoryId: activity.categoryId,
    category: activity.category ? toCategoryDto(activity.category) : null,
    startedAt: activity.startedAt?.toISOString() ?? null,
    completedAt: activity.completedAt?.toISOString() ?? null,
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
    activeSeconds: sumClosedSessionsSeconds(activity.sessions),
    hasOpenSession: activity.sessions.some((session) => session.endedAt === null),
  };
}

import type { ActivitySession } from "@prisma/client";
import { intervalSeconds } from "@observa/domain";

export interface SessionDto {
  id: string;
  activityId: string;
  startedAt: string;
  endedAt: string | null;
  /** Длительность закрытой сессии. У открытой равна нулю: она ещё не факт. */
  durationSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export function toSessionDto(session: ActivitySession): SessionDto {
  return {
    id: session.id,
    activityId: session.activityId,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    durationSeconds: intervalSeconds(session),
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  };
}

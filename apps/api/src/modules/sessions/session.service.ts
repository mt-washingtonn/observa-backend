import type { PrismaClient } from "@prisma/client";
import { findOverlapping } from "@observa/domain";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { toSessionDto } from "./session.dto.js";
import type { SessionDto } from "./session.dto.js";
import type { UpdateSessionInput } from "./session.schemas.js";

type TransactionClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

async function lockUserSessions(tx: TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
}

async function findOwnedSession(tx: TransactionClient, userId: string, sessionId: string) {
  const session = await tx.activitySession.findFirst({
    where: { id: sessionId, activity: { userId } },
  });

  if (!session) {
    throw AppError.notFound("Session not found");
  }

  return session;
}

export async function listSessions(userId: string, activityId: string): Promise<SessionDto[]> {
  const activity = await prisma.activity.findFirst({
    where: { id: activityId, userId },
    select: { id: true },
  });

  if (!activity) {
    throw AppError.notFound("Activity not found");
  }

  const sessions = await prisma.activitySession.findMany({
    where: { activityId },
    orderBy: { startedAt: "asc" },
  });

  return sessions.map(toSessionDto);
}

/**
 * §13.5: изменение границ рабочей сессии.
 *
 * Проверки идут по всем сессиям пользователя, а не только по сессиям этой
 * активности: человек не может одновременно работать над двумя задачами, поэтому
 * пересечение с чужой сессией того же пользователя так же недопустимо.
 */
export async function updateSession(
  userId: string,
  sessionId: string,
  input: UpdateSessionInput,
): Promise<SessionDto> {
  const session = await prisma.$transaction(async (tx) => {
    await lockUserSessions(tx, userId);

    const existing = await findOwnedSession(tx, userId, sessionId);

    const startedAt = input.startedAt ?? existing.startedAt;
    const endedAt = input.endedAt !== undefined ? input.endedAt : existing.endedAt;

    if (endedAt !== null && endedAt.getTime() <= startedAt.getTime()) {
      throw AppError.validation("endedAt must be later than startedAt", {
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
      });
    }

    // Открывать вторую сессию редактированием тоже нельзя: это обошло бы §13.1.
    if (endedAt === null) {
      const otherOpen = await tx.activitySession.findFirst({
        where: { endedAt: null, id: { not: sessionId }, activity: { userId } },
      });

      if (otherOpen) {
        throw AppError.activeSessionExists("Another activity session is already active", {
          sessionId: otherOpen.id,
        });
      }
    }

    // Грубая выборка-надмножество: точное решение принимает чистая функция
    // домена, чтобы правило пересечения существовало в одном месте.
    const candidates = await tx.activitySession.findMany({
      where: {
        id: { not: sessionId },
        activity: { userId },
        OR: [{ endedAt: null }, { endedAt: { gt: startedAt } }],
      },
    });

    const conflict = findOverlapping({ startedAt, endedAt }, candidates);

    if (conflict) {
      throw AppError.sessionOverlap("Session overlaps another session", {
        sessionId: conflict.id,
        startedAt: conflict.startedAt.toISOString(),
        endedAt: conflict.endedAt?.toISOString() ?? null,
      });
    }

    const updated = await tx.activitySession.update({
      where: { id: sessionId },
      data: { startedAt, endedAt },
    });

    await tx.activityEvent.create({
      data: {
        userId,
        activityId: existing.activityId,
        type: "SESSION_EDITED",
        metadata: {
          sessionId,
          before: {
            startedAt: existing.startedAt.toISOString(),
            endedAt: existing.endedAt?.toISOString() ?? null,
          },
          after: {
            startedAt: startedAt.toISOString(),
            endedAt: endedAt?.toISOString() ?? null,
          },
        },
      },
    });

    return updated;
  });

  return toSessionDto(session);
}

export async function deleteSession(userId: string, sessionId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const session = await findOwnedSession(tx, userId, sessionId);

    await tx.activitySession.delete({ where: { id: sessionId } });

    // Удаление сессии меняет измеренное время, поэтому остаётся в журнале даже
    // после исчезновения самой записи (§13.6).
    await tx.activityEvent.create({
      data: {
        userId,
        activityId: session.activityId,
        type: "SESSION_EDITED",
        metadata: {
          sessionId,
          deleted: true,
          startedAt: session.startedAt.toISOString(),
          endedAt: session.endedAt?.toISOString() ?? null,
        },
      },
    });
  });
}

import type { Prisma, PrismaClient } from "@prisma/client";
import { canTransition } from "@observa/domain";
import type { ActivityStatus } from "@observa/domain";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { toActivityDto } from "./activity.dto.js";
import type { ActivityDto } from "./activity.dto.js";

type TransactionClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

const activityInclude = {
  category: true,
  sessions: true,
} satisfies Prisma.ActivityInclude;

/**
 * Блокирует операции над сессиями одного пользователя до конца транзакции.
 *
 * Правило §13.1 — «одна открытая сессия» — нельзя выразить ограничением базы:
 * в `activity_sessions` нет колонки пользователя, связь идёт через активность.
 * Проверка «найти открытую сессию, затем создать новую» без блокировки
 * допускает гонку: два одновременных запуска пройдут проверку оба.
 */
async function lockUserSessions(tx: TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
}

async function loadOwnedActivity(tx: TransactionClient, userId: string, activityId: string) {
  const activity = await tx.activity.findFirst({
    where: { id: activityId, userId },
    include: activityInclude,
  });

  if (!activity) {
    throw AppError.notFound("Activity not found");
  }

  return activity;
}

function assertTransition(from: ActivityStatus, to: ActivityStatus): void {
  if (!canTransition(from, to)) {
    throw AppError.invalidActivityState(`Cannot change status from ${from} to ${to}`, {
      from,
      to,
    });
  }
}

async function findOpenSession(tx: TransactionClient, userId: string) {
  return tx.activitySession.findFirst({
    where: { endedAt: null, activity: { userId } },
    include: { activity: { select: { id: true, title: true } } },
  });
}

/** §13.2: запуск или продолжение работы над активностью. */
export async function startActivity(userId: string, activityId: string): Promise<ActivityDto> {
  const activity = await prisma.$transaction(async (tx) => {
    await lockUserSessions(tx, userId);

    const current = await loadOwnedActivity(tx, userId, activityId);

    assertTransition(current.status, "IN_PROGRESS");

    const openSession = await findOpenSession(tx, userId);

    if (openSession) {
      throw AppError.activeSessionExists("Another activity session is already active", {
        activityId: openSession.activity.id,
        activityTitle: openSession.activity.title,
      });
    }

    const now = new Date();
    // Первый запуск фиксирует startedAt навсегда: это момент начала работы, а не
    // момент последнего возобновления.
    const isFirstStart = current.startedAt === null;

    await tx.activitySession.create({
      data: { activityId, startedAt: now },
    });

    const updated = await tx.activity.update({
      where: { id: activityId },
      data: {
        status: "IN_PROGRESS",
        ...(isFirstStart ? { startedAt: now } : {}),
      },
      include: activityInclude,
    });

    await tx.activityEvent.create({
      data: {
        userId,
        activityId,
        type: isFirstStart ? "STARTED" : "RESUMED",
        occurredAt: now,
      },
    });

    return updated;
  });

  return toActivityDto(activity);
}

/** §13.3: пауза закрывает открытую сессию. */
export async function pauseActivity(userId: string, activityId: string): Promise<ActivityDto> {
  const activity = await prisma.$transaction(async (tx) => {
    await lockUserSessions(tx, userId);

    const current = await loadOwnedActivity(tx, userId, activityId);

    assertTransition(current.status, "PAUSED");

    const openSession = current.sessions.find((session) => session.endedAt === null);

    if (!openSession) {
      // Статус IN_PROGRESS без открытой сессии означает рассогласование данных,
      // а не обычную ошибку клиента.
      throw AppError.invalidActivityState("Activity has no open session to pause");
    }

    const now = new Date();

    await tx.activitySession.update({
      where: { id: openSession.id },
      data: { endedAt: now },
    });

    const updated = await tx.activity.update({
      where: { id: activityId },
      data: { status: "PAUSED" },
      include: activityInclude,
    });

    await tx.activityEvent.create({
      data: { userId, activityId, type: "PAUSED", occurredAt: now },
    });

    return updated;
  });

  return toActivityDto(activity);
}

/**
 * §13.4 и отмена: завершение и отмена отличаются только итоговым статусом,
 * событием и тем, проставляется ли `completedAt`.
 */
async function finishActivity(
  userId: string,
  activityId: string,
  target: "COMPLETED" | "CANCELLED",
): Promise<ActivityDto> {
  const activity = await prisma.$transaction(async (tx) => {
    await lockUserSessions(tx, userId);

    const current = await loadOwnedActivity(tx, userId, activityId);

    assertTransition(current.status, target);

    const now = new Date();
    const openSession = current.sessions.find((session) => session.endedAt === null);

    if (openSession) {
      await tx.activitySession.update({
        where: { id: openSession.id },
        data: { endedAt: now },
      });
    }

    const updated = await tx.activity.update({
      where: { id: activityId },
      data: {
        status: target,
        // completedAt отмечает завершение работы. Отменённая активность не была
        // завершена, поэтому поле остаётся пустым.
        ...(target === "COMPLETED" ? { completedAt: now } : {}),
      },
      include: activityInclude,
    });

    await tx.activityEvent.create({
      data: { userId, activityId, type: target, occurredAt: now },
    });

    return updated;
  });

  return toActivityDto(activity);
}

export async function completeActivity(userId: string, activityId: string): Promise<ActivityDto> {
  return finishActivity(userId, activityId, "COMPLETED");
}

export async function cancelActivity(userId: string, activityId: string): Promise<ActivityDto> {
  return finishActivity(userId, activityId, "CANCELLED");
}

/** Текущая открытая сессия пользователя — основа таймера на dashboard. */
export async function getCurrentActivity(userId: string): Promise<ActivityDto | null> {
  const openSession = await findOpenSession(prisma, userId);

  if (!openSession) {
    return null;
  }

  const activity = await prisma.activity.findUnique({
    where: { id: openSession.activityId },
    include: activityInclude,
  });

  return activity ? toActivityDto(activity) : null;
}

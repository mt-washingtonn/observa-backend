import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { toActivityDto } from "./activity.dto.js";
import type { ActivityDto } from "./activity.dto.js";
import type {
  CreateActivityInput,
  ListActivitiesQuery,
  UpdateActivityInput,
} from "./activity.schemas.js";

/** Категория и сессии нужны каждому ответу: DTO считает по ним активное время. */
const activityInclude = {
  category: true,
  sessions: true,
} satisfies Prisma.ActivityInclude;

export interface ActivityListResult {
  activities: ActivityDto[];
  total: number;
  limit: number;
  offset: number;
}

async function findOwnedActivity(userId: string, activityId: string) {
  const activity = await prisma.activity.findFirst({
    where: { id: activityId, userId },
    include: activityInclude,
  });

  if (!activity) {
    throw AppError.notFound("Activity not found");
  }

  return activity;
}

/**
 * Проверяет, что категория принадлежит тому же пользователю.
 *
 * Без этой проверки можно было бы привязать свою активность к чужой категории:
 * внешний ключ этого не запрещает, потому что связь идёт через categoryId, а не
 * через пользователя.
 */
async function assertCategoryOwned(userId: string, categoryId: string): Promise<void> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    select: { id: true },
  });

  if (!category) {
    throw AppError.notFound("Category not found");
  }
}

export async function listActivities(
  userId: string,
  query: ListActivitiesQuery,
): Promise<ActivityListResult> {
  const where: Prisma.ActivityWhereInput = { userId };

  if (query.status && query.status.length > 0) {
    where.status = { in: query.status };
  }

  if (query.categoryId) {
    where.categoryId = query.categoryId;
  }

  if (query.search) {
    where.title = { contains: query.search, mode: "insensitive" };
  }

  // Счёт и страница берутся одной транзакцией: иначе между запросами могла бы
  // появиться новая активность, и total не соответствовал бы выдаче.
  const [total, activities] = await prisma.$transaction([
    prisma.activity.count({ where }),
    prisma.activity.findMany({
      where,
      include: activityInclude,
      orderBy: { [query.sort]: query.order },
      take: query.limit,
      skip: query.offset,
    }),
  ]);

  return {
    activities: activities.map(toActivityDto),
    total,
    limit: query.limit,
    offset: query.offset,
  };
}

export async function getActivity(userId: string, activityId: string): Promise<ActivityDto> {
  return toActivityDto(await findOwnedActivity(userId, activityId));
}

export async function createActivity(
  userId: string,
  input: CreateActivityInput,
): Promise<ActivityDto> {
  if (input.categoryId) {
    await assertCategoryOwned(userId, input.categoryId);
  }

  // Создание активности и событие CREATED — один факт, поэтому одна транзакция
  // (§11.5): активность без записи в журнале сделала бы историю неполной.
  const activity = await prisma.$transaction(async (tx) => {
    const created = await tx.activity.create({
      data: {
        userId,
        title: input.title,
        description: input.description ?? null,
        categoryId: input.categoryId ?? null,
      },
      include: activityInclude,
    });

    await tx.activityEvent.create({
      data: { userId, activityId: created.id, type: "CREATED" },
    });

    return created;
  });

  return toActivityDto(activity);
}

export async function updateActivity(
  userId: string,
  activityId: string,
  input: UpdateActivityInput,
): Promise<ActivityDto> {
  await findOwnedActivity(userId, activityId);

  if (input.categoryId) {
    await assertCategoryOwned(userId, input.categoryId);
  }

  const data: Prisma.ActivityUpdateInput = {};

  if (input.title !== undefined) {
    data.title = input.title;
  }

  if (input.description !== undefined) {
    data.description = input.description;
  }

  if (input.categoryId !== undefined) {
    data.category = input.categoryId ? { connect: { id: input.categoryId } } : { disconnect: true };
  }

  const activity = await prisma.activity.update({
    where: { id: activityId },
    data,
    include: activityInclude,
  });

  return toActivityDto(activity);
}

export async function deleteActivity(userId: string, activityId: string): Promise<void> {
  await findOwnedActivity(userId, activityId);

  // Сессии и события уходят каскадом: без активности они теряют смысл, а §13.6
  // разрешает физическое удаление пользовательских данных на этом этапе.
  await prisma.activity.delete({ where: { id: activityId } });
}

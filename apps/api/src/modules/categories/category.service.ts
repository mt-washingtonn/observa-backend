import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { toCategoryDto } from "./category.dto.js";
import type { CategoryDto } from "./category.dto.js";
import type { CreateCategoryInput, UpdateCategoryInput } from "./category.schemas.js";

/**
 * Категория пользователя или отказ.
 *
 * Чужая категория даёт NOT_FOUND, а не FORBIDDEN: иначе ответ подтверждал бы,
 * что запись с таким идентификатором существует у кого-то другого.
 */
async function findOwnedCategory(userId: string, categoryId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });

  if (!category) {
    throw AppError.notFound("Category not found");
  }

  return category;
}

export async function listCategories(userId: string): Promise<CategoryDto[]> {
  const categories = await prisma.category.findMany({
    where: { userId },
    orderBy: { name: "asc" },
  });

  return categories.map(toCategoryDto);
}

export async function createCategory(
  userId: string,
  input: CreateCategoryInput,
): Promise<CategoryDto> {
  const duplicate = await prisma.category.findFirst({
    where: { userId, name: input.name },
  });

  if (duplicate) {
    throw AppError.conflict("Category with this name already exists");
  }

  const category = await prisma.category.create({
    data: {
      userId,
      name: input.name,
      description: input.description ?? null,
    },
  });

  return toCategoryDto(category);
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<CategoryDto> {
  await findOwnedCategory(userId, categoryId);

  if (input.name !== undefined) {
    const duplicate = await prisma.category.findFirst({
      where: { userId, name: input.name, id: { not: categoryId } },
    });

    if (duplicate) {
      throw AppError.conflict("Category with this name already exists");
    }
  }

  // Поля собираются по одному: с exactOptionalPropertyTypes передача
  // `{ name: undefined }` означала бы «стереть значение», а не «не менять».
  const data: Prisma.CategoryUpdateInput = {};

  if (input.name !== undefined) {
    data.name = input.name;
  }

  if (input.description !== undefined) {
    data.description = input.description;
  }

  const category = await prisma.category.update({
    where: { id: categoryId },
    data,
  });

  return toCategoryDto(category);
}

export async function deleteCategory(userId: string, categoryId: string): Promise<void> {
  await findOwnedCategory(userId, categoryId);

  // Активности не удаляются: схема задаёт onDelete: SetNull, поэтому они
  // остаются без категории. Факт работы важнее его классификации (§11.2).
  await prisma.category.delete({ where: { id: categoryId } });
}

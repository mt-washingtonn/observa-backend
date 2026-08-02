import type { Request, Response } from "express";
import { requireUserId } from "../../middleware/authenticate.js";
import { requireParam } from "../../middleware/validate.js";
import * as categoryService from "./category.service.js";
import type { CreateCategoryInput, UpdateCategoryInput } from "./category.schemas.js";

export async function list(req: Request, res: Response): Promise<void> {
  const categories = await categoryService.listCategories(requireUserId(req));

  res.status(200).json({ categories });
}

export async function create(req: Request, res: Response): Promise<void> {
  const category = await categoryService.createCategory(
    requireUserId(req),
    req.body as CreateCategoryInput,
  );

  res.status(201).json({ category });
}

export async function update(req: Request, res: Response): Promise<void> {
  const category = await categoryService.updateCategory(
    requireUserId(req),
    requireParam(req, "id"),
    req.body as UpdateCategoryInput,
  );

  res.status(200).json({ category });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await categoryService.deleteCategory(requireUserId(req), requireParam(req, "id"));

  res.status(204).send();
}

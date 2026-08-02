import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { createCategorySchema, idParamSchema, updateCategorySchema } from "./category.schemas.js";
import * as categoryController from "./category.controller.js";

export function createCategoryRouter(): Router {
  const router = Router();

  // Категории существуют только внутри учётной записи, публичных маршрутов нет.
  router.use(authenticate);

  router.get("/", categoryController.list);
  router.post("/", validateBody(createCategorySchema), categoryController.create);
  router.patch(
    "/:id",
    validateParams(idParamSchema),
    validateBody(updateCategorySchema),
    categoryController.update,
  );
  router.delete("/:id", validateParams(idParamSchema), categoryController.remove);

  return router;
}

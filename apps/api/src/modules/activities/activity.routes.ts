import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { createActivitySchema, idParamSchema, updateActivitySchema } from "./activity.schemas.js";
import * as activityController from "./activity.controller.js";

export function createActivityRouter(): Router {
  const router = Router();

  router.use(authenticate);

  router.get("/", activityController.list);
  router.post("/", validateBody(createActivitySchema), activityController.create);
  router.get("/:id", validateParams(idParamSchema), activityController.getById);
  router.patch(
    "/:id",
    validateParams(idParamSchema),
    validateBody(updateActivitySchema),
    activityController.update,
  );
  router.delete("/:id", validateParams(idParamSchema), activityController.remove);

  return router;
}

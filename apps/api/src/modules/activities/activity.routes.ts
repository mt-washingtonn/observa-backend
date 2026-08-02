import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { createActivitySchema, idParamSchema, updateActivitySchema } from "./activity.schemas.js";
import * as activityController from "./activity.controller.js";
import * as sessionController from "../sessions/session.controller.js";

export function createActivityRouter(): Router {
  const router = Router();

  router.use(authenticate);

  router.get("/", activityController.list);
  router.post("/", validateBody(createActivitySchema), activityController.create);

  // Объявляется до "/:id", иначе Express принял бы "current" за идентификатор.
  router.get("/current", activityController.current);

  router.get("/:id", validateParams(idParamSchema), activityController.getById);
  router.patch(
    "/:id",
    validateParams(idParamSchema),
    validateBody(updateActivitySchema),
    activityController.update,
  );
  router.delete("/:id", validateParams(idParamSchema), activityController.remove);

  // Сессии перечисляются в контексте активности (§16), поэтому маршрут живёт
  // здесь, а обработчик — в модуле сессий.
  router.get("/:id/sessions", validateParams(idParamSchema), sessionController.listForActivity);

  router.post("/:id/start", validateParams(idParamSchema), activityController.start);
  router.post("/:id/pause", validateParams(idParamSchema), activityController.pause);
  router.post("/:id/complete", validateParams(idParamSchema), activityController.complete);
  router.post("/:id/cancel", validateParams(idParamSchema), activityController.cancel);

  return router;
}

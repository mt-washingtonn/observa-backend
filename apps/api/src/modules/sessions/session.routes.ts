import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { idParamSchema, updateSessionSchema } from "./session.schemas.js";
import * as sessionController from "./session.controller.js";

/** Маршруты вида /sessions/:id. Список сессий живёт под активностью (§16). */
export function createSessionRouter(): Router {
  const router = Router();

  router.use(authenticate);

  router.patch(
    "/:id",
    validateParams(idParamSchema),
    validateBody(updateSessionSchema),
    sessionController.update,
  );
  router.delete("/:id", validateParams(idParamSchema), sessionController.remove);

  return router;
}

import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateParams } from "../../middleware/validate.js";
import { idParamSchema } from "./analytics.schemas.js";
import * as analyticsController from "./analytics.controller.js";

export function createAnalyticsRouter(): Router {
  const router = Router();

  router.use(authenticate);

  router.get("/overview", analyticsController.overview);
  router.get("/categories", analyticsController.byCategory);
  router.get("/trends", analyticsController.trends);
  router.get("/activities/:id", validateParams(idParamSchema), analyticsController.forActivity);

  return router;
}

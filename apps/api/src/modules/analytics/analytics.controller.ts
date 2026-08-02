import type { Request, Response } from "express";
import { requireUserId } from "../../middleware/authenticate.js";
import { requireParam } from "../../middleware/validate.js";
import { periodSchema } from "./analytics.schemas.js";
import * as analyticsService from "./analytics.service.js";

export async function overview(req: Request, res: Response): Promise<void> {
  const period = periodSchema.parse(req.query);

  res.status(200).json(await analyticsService.getOverview(requireUserId(req), period));
}

export async function byCategory(req: Request, res: Response): Promise<void> {
  const period = periodSchema.parse(req.query);

  res.status(200).json(await analyticsService.getByCategory(requireUserId(req), period));
}

export async function trends(req: Request, res: Response): Promise<void> {
  const period = periodSchema.parse(req.query);

  res.status(200).json(await analyticsService.getTrends(requireUserId(req), period));
}

export async function forActivity(req: Request, res: Response): Promise<void> {
  const result = await analyticsService.getActivityAnalytics(
    requireUserId(req),
    requireParam(req, "id"),
  );

  res.status(200).json(result);
}

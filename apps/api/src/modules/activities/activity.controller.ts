import type { Request, Response } from "express";
import { requireUserId } from "../../middleware/authenticate.js";
import { requireParam } from "../../middleware/validate.js";
import { listActivitiesSchema } from "./activity.schemas.js";
import * as activityService from "./activity.service.js";
import * as lifecycleService from "./lifecycle.service.js";
import type { CreateActivityInput, UpdateActivityInput } from "./activity.schemas.js";

export async function list(req: Request, res: Response): Promise<void> {
  // Параметры строки запроса разбираются здесь, а не в middleware: в Express 5
  // `req.query` — вычисляемое свойство и заменить его нельзя.
  const query = listActivitiesSchema.parse(req.query);
  const result = await activityService.listActivities(requireUserId(req), query);

  res.status(200).json(result);
}

export async function getById(req: Request, res: Response): Promise<void> {
  const activity = await activityService.getActivity(requireUserId(req), requireParam(req, "id"));

  res.status(200).json({ activity });
}

export async function create(req: Request, res: Response): Promise<void> {
  const activity = await activityService.createActivity(
    requireUserId(req),
    req.body as CreateActivityInput,
  );

  res.status(201).json({ activity });
}

export async function update(req: Request, res: Response): Promise<void> {
  const activity = await activityService.updateActivity(
    requireUserId(req),
    requireParam(req, "id"),
    req.body as UpdateActivityInput,
  );

  res.status(200).json({ activity });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await activityService.deleteActivity(requireUserId(req), requireParam(req, "id"));

  res.status(204).send();
}

export async function current(req: Request, res: Response): Promise<void> {
  const activity = await lifecycleService.getCurrentActivity(requireUserId(req));

  res.status(200).json({ activity });
}

export async function start(req: Request, res: Response): Promise<void> {
  const activity = await lifecycleService.startActivity(
    requireUserId(req),
    requireParam(req, "id"),
  );

  res.status(200).json({ activity });
}

export async function pause(req: Request, res: Response): Promise<void> {
  const activity = await lifecycleService.pauseActivity(
    requireUserId(req),
    requireParam(req, "id"),
  );

  res.status(200).json({ activity });
}

export async function complete(req: Request, res: Response): Promise<void> {
  const activity = await lifecycleService.completeActivity(
    requireUserId(req),
    requireParam(req, "id"),
  );

  res.status(200).json({ activity });
}

export async function cancel(req: Request, res: Response): Promise<void> {
  const activity = await lifecycleService.cancelActivity(
    requireUserId(req),
    requireParam(req, "id"),
  );

  res.status(200).json({ activity });
}

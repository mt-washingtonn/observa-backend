import type { Request, Response } from "express";
import { requireUserId } from "../../middleware/authenticate.js";
import { requireParam } from "../../middleware/validate.js";
import * as sessionService from "./session.service.js";
import type { UpdateSessionInput } from "./session.schemas.js";

export async function listForActivity(req: Request, res: Response): Promise<void> {
  const sessions = await sessionService.listSessions(requireUserId(req), requireParam(req, "id"));

  res.status(200).json({ sessions });
}

export async function update(req: Request, res: Response): Promise<void> {
  const session = await sessionService.updateSession(
    requireUserId(req),
    requireParam(req, "id"),
    req.body as UpdateSessionInput,
  );

  res.status(200).json({ session });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await sessionService.deleteSession(requireUserId(req), requireParam(req, "id"));

  res.status(204).send();
}

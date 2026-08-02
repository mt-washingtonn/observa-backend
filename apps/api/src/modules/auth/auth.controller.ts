import type { Request, Response } from "express";
import { requireUserId } from "../../middleware/authenticate.js";
import * as authService from "./auth.service.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

export async function register(req: Request, res: Response): Promise<void> {
  const result = await authService.register(req.body as RegisterInput);

  res.status(201).json(result);
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.login(req.body as LoginInput);

  res.status(200).json(result);
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getCurrentUser(requireUserId(req));

  res.status(200).json({ user });
}

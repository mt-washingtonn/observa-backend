import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { signAccessToken, verifyAccessToken } from "./jwt.js";
import { JWT_SECRET } from "../config/env.js";
import { AppError } from "../errors/app-error.js";

const USER_ID = "8f14e45f-ceea-4670-a2c1-4d2f0c1b9a77";

describe("signAccessToken", () => {
  it("кладёт идентификатор пользователя в sub", () => {
    const payload = verifyAccessToken(signAccessToken(USER_ID));

    expect(payload.sub).toBe(USER_ID);
  });

  it("не кладёт в токен ничего, кроме sub и служебных полей", () => {
    const decoded = jwt.decode(signAccessToken(USER_ID)) as Record<string, unknown>;

    expect(Object.keys(decoded).sort()).toEqual(["exp", "iat", "sub"]);
  });
});

describe("verifyAccessToken", () => {
  it("отклоняет токен, подписанный чужим секретом", () => {
    const foreign = jwt.sign({ sub: USER_ID }, "another-secret-that-is-long-enough-here");

    expect(() => verifyAccessToken(foreign)).toThrow(AppError);
  });

  it("отклоняет истёкший токен", () => {
    const expired = jwt.sign({ sub: USER_ID }, JWT_SECRET, { expiresIn: "-1s" });

    expect(() => verifyAccessToken(expired)).toThrow(AppError);
  });

  it("отклоняет токен без sub", () => {
    const noSubject = jwt.sign({ role: "admin" }, JWT_SECRET);

    expect(() => verifyAccessToken(noSubject)).toThrow(AppError);
  });

  it("отклоняет мусор вместо токена", () => {
    expect(() => verifyAccessToken("not-a-token")).toThrow(AppError);
  });

  it("сообщает UNAUTHORIZED, не раскрывая причину", () => {
    try {
      verifyAccessToken("not-a-token");
      expect.unreachable("должно было выбросить исключение");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("UNAUTHORIZED");
      expect((error as AppError).httpStatus).toBe(401);
    }
  });
});

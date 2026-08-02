import { describe, expect, it } from "vitest";
import { fakeVerifyPassword, hashPassword, verifyPassword } from "./password.js";

describe("hashPassword", () => {
  it("не возвращает исходный пароль", async () => {
    const hash = await hashPassword("correct horse battery staple");

    expect(hash).not.toContain("correct horse battery staple");
    expect(hash.startsWith("$2b$")).toBe(true);
  });

  it("даёт разные хеши для одного пароля из-за случайной соли", async () => {
    const first = await hashPassword("same-password");
    const second = await hashPassword("same-password");

    expect(first).not.toBe(second);
  });
});

describe("verifyPassword", () => {
  it("подтверждает верный пароль", async () => {
    const hash = await hashPassword("s3cret-password");

    await expect(verifyPassword("s3cret-password", hash)).resolves.toBe(true);
  });

  it("отклоняет неверный пароль", async () => {
    const hash = await hashPassword("s3cret-password");

    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
  });

  it("различает пароли, отличающиеся регистром", async () => {
    const hash = await hashPassword("CaseSensitive");

    await expect(verifyPassword("casesensitive", hash)).resolves.toBe(false);
  });
});

describe("fakeVerifyPassword", () => {
  it("всегда возвращает false", async () => {
    await expect(fakeVerifyPassword("anything")).resolves.toBe(false);
  });
});

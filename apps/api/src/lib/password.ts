import bcrypt from "bcrypt";

const SALT_ROUNDS = 12;

/**
 * Хеш пароля, который заведомо никому не принадлежит.
 *
 * Нужен, чтобы вход с несуществующим email занимал столько же времени, сколько
 * вход с существующим. Без этого разница во времени ответа выдаёт, зарегистрирован
 * ли адрес.
 */
const DUMMY_HASH = bcrypt.hashSync("observa-dummy-password-for-timing-safety", SALT_ROUNDS);

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

/** Сжигает то же время, что и настоящая проверка, и всегда возвращает false. */
export async function fakeVerifyPassword(plainPassword: string): Promise<false> {
  await bcrypt.compare(plainPassword, DUMMY_HASH);

  return false;
}

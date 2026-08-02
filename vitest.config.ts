import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/**/src/**/*.test.ts", "packages/**/src/**/*.test.ts"],
    // Интеграционные тесты пишут в общую базу, поэтому файлы выполняются
    // последовательно: параллельный запуск давал бы гонки на уникальном email.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
    },
  },
});

import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Presence of this file disables Prisma's implicit .env loading, so load it here.
const envFile = path.join(import.meta.dirname, ".env");
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
});

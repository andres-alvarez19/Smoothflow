import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["integration/**/*.integration.test.ts"],
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.BDD_DATABASE_URL ??
        "postgresql://smoothflow:changeme@localhost:5434/smoothflow_bdd",
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY ?? "dev-only-change-in-production-32b",
    },
  },
});

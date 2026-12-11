import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

import unitConfig from "./vitest.config.js";

const workspaceRoot = fileURLToPath(new URL("../../", import.meta.url));
const combinedCoverage = process.env.SMOOTHFLOW_COMBINED_COVERAGE === "1";

export default defineConfig({
  test: {
    include: [
      "integration/**/*.integration.test.ts",
      ...(combinedCoverage ? (unitConfig.test?.include ?? []) : []),
    ],
    coverage: {
      enabled: combinedCoverage,
      provider: "v8",
      reporter: ["text-summary", ["lcovonly", { projectRoot: workspaceRoot }]],
      reportsDirectory: "../../coverage/api-combined",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
    },
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.BDD_DATABASE_URL ??
        "postgresql://smoothflow:changeme@localhost:5434/smoothflow_bdd",
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY ?? "dev-only-change-in-production-32b",
    },
  },
});

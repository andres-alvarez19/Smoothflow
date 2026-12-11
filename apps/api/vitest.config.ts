import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    pool: "forks",
    coverage: {
      provider: "v8",
      // projectRoot: rutas del lcov relativas a la raíz del monorepo (lo que SonarQube espera)
      reporter: ["text", "html", ["lcov", { projectRoot: "../.." }]],
      reportsDirectory: "coverage",
      // Alcance: módulos que implementan el 40% de CU (UC1–UC5, UC13)
      include: [
        "src/use-cases/appointments.ts",
        "src/use-cases/auth.ts",
        "src/use-cases/patients.ts",
        "src/domain/scheduling/**/*.ts",
        "src/domain/access/**/*.ts",
        "src/domain/mappers/**/*.ts",
        "src/domain/errors.ts",
      ],
      exclude: ["src/**/*.test.ts"],
      thresholds: {
        lines: 70,
        branches: 70,
      },
    },
  },
});
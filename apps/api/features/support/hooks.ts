import { AfterAll, Before, BeforeAll } from "@cucumber/cucumber";
import { pool } from "../../src/infrastructure/db/client.js";
import { runMigrations } from "../../src/infrastructure/db/migrate.js";
import { assertTestDatabase, resetTestDatabase, seedTestClinic } from "./fixtures.js";
import type { SmoothFlowWorld } from "./world.js";

BeforeAll(async () => {
  assertTestDatabase();
  await runMigrations();
});

Before(async function (this: SmoothFlowWorld) {
  await resetTestDatabase();
  await seedTestClinic(this);
});

AfterAll(async () => {
  await pool.end();
});

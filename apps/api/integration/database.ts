import { afterAll, beforeAll, beforeEach } from "vitest";
import type { SessionUser } from "@smoothflow/shared";
import {
  assertTestDatabase,
  resetTestDatabase,
  seedTestClinic,
} from "../features/support/fixtures.js";
import { pool } from "../src/infrastructure/db/client.js";
import { runMigrations } from "../src/infrastructure/db/migrate.js";

export function useTestClinic() {
  const fixture = {
    clinicId: "",
    specialtyId: "",
    practitionerId: "",
    secretaries: [] as SessionUser[],
    patients: new Map<string, string>(),
    patientSessions: [] as SessionUser[],
    loginUser: null as SessionUser | null,
    loginPassword: "",
    revokedUser: null as SessionUser | null,
    revokedPassword: "",
  };

  beforeAll(async () => {
    assertTestDatabase();
    await runMigrations();
  });

  beforeEach(async () => {
    await resetTestDatabase();
    await seedTestClinic(fixture);
  });

  afterAll(async () => {
    await pool.end();
  });

  return fixture;
}

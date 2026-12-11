import { AfterAll, Before, BeforeAll } from "@cucumber/cucumber";
import type { SessionUser } from "@smoothflow/shared";
import { db, pool } from "../../src/infrastructure/db/client.js";
import { runMigrations } from "../../src/infrastructure/db/migrate.js";
import { passwordHasher } from "../../src/infrastructure/auth/password.js";
import {
  clinics,
  patients,
  practitioners,
  specialties,
  users,
} from "../../src/infrastructure/db/schema.js";
import type { SmoothFlowWorld } from "./world.js";

BeforeAll(async () => {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (process.env.NODE_ENV !== "test" || !databaseUrl.includes("smoothflow_bdd")) {
    throw new Error(
      "Las pruebas BDD requieren NODE_ENV=test y una base dedicada smoothflow_bdd para evitar borrar datos de desarrollo.",
    );
  }
  await runMigrations();
});

Before(async function (this: SmoothFlowWorld) {
  await pool.query('TRUNCATE TABLE "clinics" CASCADE');

  const [clinic] = await db
    .insert(clinics)
    .values({ name: "Clínica BDD Foro 4", timezone: "America/Santiago" })
    .returning();

  const secretaryRows = await db
    .insert(users)
    .values([
      {
        clinicId: clinic.id,
        email: "secretaria.bdd.1@smoothflow.test",
        passwordHash: "bdd-not-used",
        role: "secretaria",
        givenName: "Secretaria",
        familyName: "Uno",
      },
      {
        clinicId: clinic.id,
        email: "secretaria.bdd.2@smoothflow.test",
        passwordHash: "bdd-not-used",
        role: "secretaria",
        givenName: "Secretaria",
        familyName: "Dos",
      },
    ])
    .returning();

  const [specialty] = await db
    .insert(specialties)
    .values({
      clinicId: clinic.id,
      name: "Medicina General BDD",
      description: "Fixture Foro 4",
    })
    .returning();

  const [practitioner] = await db
    .insert(practitioners)
    .values({
      clinicId: clinic.id,
      specialtyId: specialty.id,
      givenName: "Médico",
      familyName: "A",
      email: "medico.a@smoothflow.test",
    })
    .returning();

  const patientRows = await db
    .insert(patients)
    .values([
      {
        clinicId: clinic.id,
        givenName: "Paciente",
        familyName: "P001",
        email: "p001@smoothflow.test",
      },
      {
        clinicId: clinic.id,
        givenName: "Paciente",
        familyName: "P002",
        email: "p002@smoothflow.test",
      },
      {
        clinicId: clinic.id,
        givenName: "Paciente",
        familyName: "P003",
        email: "p003@smoothflow.test",
      },
    ])
    .returning();

  // Pacientes de portal (con cuenta de usuario vinculada) para los flujos de
  // autogestión UC1/UC2/UC3. Se registran en el mapa de pacientes con los
  // códigos "P004" y "P005" para reutilizar los pasos de fixtures existentes.
  const portalPassword = "Password123!";
  const portalPasswordHash = await passwordHasher.hash(portalPassword);
  const portalUserRows = await db
    .insert(users)
    .values([
      {
        clinicId: clinic.id,
        email: "paciente.portal.1@smoothflow.test",
        passwordHash: portalPasswordHash,
        role: "paciente",
        givenName: "Paciente",
        familyName: "Portal Uno",
      },
      {
        clinicId: clinic.id,
        email: "paciente.portal.2@smoothflow.test",
        passwordHash: portalPasswordHash,
        role: "paciente",
        givenName: "Paciente",
        familyName: "Portal Dos",
      },
    ])
    .returning();

  const portalPatientRows = await db
    .insert(patients)
    .values([
      {
        clinicId: clinic.id,
        userId: portalUserRows[0].id,
        givenName: "Paciente",
        familyName: "Portal Uno",
        email: "paciente.portal.1@smoothflow.test",
      },
      {
        clinicId: clinic.id,
        userId: portalUserRows[1].id,
        givenName: "Paciente",
        familyName: "Portal Dos",
        email: "paciente.portal.2@smoothflow.test",
      },
    ])
    .returning();

  // Usuario de personal con credenciales válidas y una cuenta desvinculada para
  // el caso de uso UC13 (Autenticar Usuario).
  const [loginUserRow] = await db
    .insert(users)
    .values({
      clinicId: clinic.id,
      email: "secretaria.login@smoothflow.test",
      passwordHash: portalPasswordHash,
      role: "secretaria",
      givenName: "Secretaria",
      familyName: "Login",
    })
    .returning();

  const [revokedUserRow] = await db
    .insert(users)
    .values({
      clinicId: clinic.id,
      email: "secretaria.revocada@smoothflow.test",
      passwordHash: portalPasswordHash,
      role: "secretaria",
      givenName: "Secretaria",
      familyName: "Revocada",
      active: false,
      revokedAt: new Date(),
    })
    .returning();

  this.clinicId = clinic.id;
  this.specialtyId = specialty.id;
  this.practitionerId = practitioner.id;
  this.secretaries = secretaryRows.map(
    (row): SessionUser => ({
      id: row.id,
      clinicId: row.clinicId,
      email: row.email,
      role: row.role,
      givenName: row.givenName,
      familyName: row.familyName,
      active: row.active,
    }),
  );
  this.patients.set("P001", patientRows[0].id);
  this.patients.set("P002", patientRows[1].id);
  this.patients.set("P003", patientRows[2].id);
  this.patients.set("P004", portalPatientRows[0].id);
  this.patients.set("P005", portalPatientRows[1].id);

  this.patientSessions = portalUserRows.map(
    (row): SessionUser => ({
      id: row.id,
      clinicId: row.clinicId,
      email: row.email,
      role: row.role,
      givenName: row.givenName,
      familyName: row.familyName,
      active: row.active,
    }),
  );

  this.loginUser = {
    id: loginUserRow.id,
    clinicId: loginUserRow.clinicId,
    email: loginUserRow.email,
    role: loginUserRow.role,
    givenName: loginUserRow.givenName,
    familyName: loginUserRow.familyName,
    active: loginUserRow.active,
  };
  this.loginPassword = portalPassword;

  this.revokedUser = {
    id: revokedUserRow.id,
    clinicId: revokedUserRow.clinicId,
    email: revokedUserRow.email,
    role: revokedUserRow.role,
    givenName: revokedUserRow.givenName,
    familyName: revokedUserRow.familyName,
    active: revokedUserRow.active,
  };
  this.revokedPassword = portalPassword;
});

AfterAll(async () => {
  await pool.end();
});

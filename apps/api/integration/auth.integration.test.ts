import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { loginUser } from "../src/composition/container.js";
import { db } from "../src/infrastructure/db/client.js";
import { auditLogs } from "../src/infrastructure/db/schema.js";
import { useTestClinic } from "./database.js";

const fixture = useTestClinic();
const ip = "127.0.0.1";

function auditEntries() {
  return db.select().from(auditLogs).where(eq(auditLogs.clinicId, fixture.clinicId));
}

function validLogin() {
  return loginUser({
    email: fixture.loginUser!.email,
    password: fixture.loginPassword,
  }, ip);
}

test("autentica una cuenta activa con su contraseña persistida", async () => {
  expect(await validLogin()).toEqual(fixture.loginUser);
});

test("rechaza una contraseña incorrecta sin registrar un inicio de sesión", async () => {
  await expect(loginUser({
    email: fixture.loginUser!.email,
    password: "ContraseñaIncorrecta123!",
  }, ip)).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  expect(await auditEntries()).toEqual([]);
});

test("rechaza una cuenta desactivada con contraseña válida", async () => {
  await expect(loginUser({
    email: fixture.revokedUser!.email,
    password: fixture.revokedPassword,
  }, ip)).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  expect(await auditEntries()).toEqual([]);
});

test("persiste el evento LOGIN con usuario, clínica e IP", async () => {
  const user = await validLogin();
  expect(await auditEntries()).toEqual([expect.objectContaining({
    clinicId: fixture.clinicId,
    userId: user.id,
    action: "LOGIN",
    resource: "session",
    ipAddress: ip,
    createdAt: expect.any(Date),
  })]);
});

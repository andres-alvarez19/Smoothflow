import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { Given, Then, When } from "@cucumber/cucumber";
import { AuthError } from "../../src/domain/errors.js";
import { db } from "../../src/infrastructure/db/client.js";
import { auditLogs } from "../../src/infrastructure/db/schema.js";
import { container } from "../../src/composition/container.js";
import type { SmoothFlowWorld } from "../support/world.js";

const authUseCases = container.authUseCases;

Given("que existe un usuario de personal activo con credenciales válidas", function (this: SmoothFlowWorld) {
  assert.ok(this.loginUser, "Usuario de login no definido");
  assert.equal(this.loginUser.role, "secretaria");
  assert.equal(this.loginUser.active, true);
});

Given("que existe un usuario de personal desactivado", function (this: SmoothFlowWorld) {
  assert.ok(this.revokedUser, "Usuario desactivado no definido");
  assert.equal(this.revokedUser.active, false);
});

When("el usuario inicia sesión con su correo y contraseña correctos", async function (this: SmoothFlowWorld) {
  assert.ok(this.loginUser);
  this.lastError = null;
  this.authResult = await authUseCases.loginUser(
    { email: this.loginUser.email, password: this.loginPassword },
    "127.0.0.1",
  );
});

When("el usuario inicia sesión con una contraseña incorrecta", async function (this: SmoothFlowWorld) {
  assert.ok(this.loginUser);
  this.authResult = null;
  this.lastError = null;

  try {
    this.authResult = await authUseCases.loginUser(
      { email: this.loginUser.email, password: "contraseña-incorrecta" },
      "127.0.0.1",
    );
  } catch (error) {
    this.lastError = error;
  }
});

When("el usuario intenta iniciar sesión con las credenciales de la cuenta desactivada", async function (this: SmoothFlowWorld) {
  assert.ok(this.revokedUser);
  this.authResult = null;
  this.lastError = null;

  try {
    this.authResult = await authUseCases.loginUser(
      { email: this.revokedUser.email, password: this.revokedPassword },
      "127.0.0.1",
    );
  } catch (error) {
    this.lastError = error;
  }
});

Then("se establece una sesión válida con su rol", function (this: SmoothFlowWorld) {
  assert.ok(this.authResult, "No se estableció una sesión");
  assert.ok(this.loginUser);
  assert.equal(this.authResult.id, this.loginUser.id);
  assert.equal(this.authResult.role, "secretaria");
  assert.equal(this.authResult.email, this.loginUser.email);
});

Then("el acceso queda registrado en la auditoría", async function (this: SmoothFlowWorld) {
  assert.ok(this.loginUser);
  const rows = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(and(eq(auditLogs.action, "LOGIN"), eq(auditLogs.userId, this.loginUser.id)));
  assert.ok(rows.length >= 1, "Se esperaba al menos un registro LOGIN en la auditoría");
});

Then("el sistema rechaza el acceso", function (this: SmoothFlowWorld) {
  assert.ok(this.lastError instanceof AuthError, "Se esperaba AuthError");
});

Then("no se establece una sesión válida", function (this: SmoothFlowWorld) {
  assert.equal(this.authResult, null);
});

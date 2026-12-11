import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { ForbiddenError } from "../../src/domain/errors.js";
import { appointmentRepository } from "../../src/infrastructure/db/repositories/appointment.repository.js";
import { container } from "../../src/composition/container.js";
import type { SmoothFlowWorld } from "../support/world.js";

const appointmentUseCases = container.appointmentUseCases;

Given(
  "que existe una cita confirmada {string} del paciente {string} con el médico {string} a {int} horas desde ahora",
  async function (
    this: SmoothFlowWorld,
    appointmentAlias: string,
    patientCode: string,
    practitionerName: string,
    hours: number,
  ) {
    assert.equal(practitionerName, this.practitionerName);
    const slot = this.defineRelativeBlockInHours(`BLOCK-${appointmentAlias}`, hours);
    const created = await appointmentRepository.create({
      clinicId: this.clinicId,
      patientId: this.getPatientId(patientCode),
      practitionerId: this.practitionerId,
      status: "confirmado",
      startAt: slot.startAt,
      endAt: slot.endAt,
      notes: "Cita fixture BDD",
      createdByUserId: this.secretaries[0].id,
    });
    this.appointments.set(appointmentAlias, created.id);
  },
);

When("el paciente cancela la cita {string}", async function (this: SmoothFlowWorld, appointmentAlias: string) {
  const patient = this.getPatientSession(0);
  this.lastResult = await appointmentUseCases.updateAppointment(
    patient,
    this.getAppointmentId(appointmentAlias),
    { status: "cancelado" },
    "127.0.0.1",
  );
});

When("el paciente intenta cancelar la cita {string}", async function (this: SmoothFlowWorld, appointmentAlias: string) {
  const patient = this.getPatientSession(0);
  this.lastError = null;

  try {
    this.lastResult = await appointmentUseCases.updateAppointment(
      patient,
      this.getAppointmentId(appointmentAlias),
      { status: "cancelado" },
      "127.0.0.1",
    );
  } catch (error) {
    this.lastError = error;
  }
});

Then(
  "la cita {string} queda con estado {string}",
  async function (this: SmoothFlowWorld, appointmentAlias: string, status: string) {
    const entity = await appointmentRepository.findById(this.getAppointmentId(appointmentAlias));
    assert.ok(entity, `Cita no encontrada: ${appointmentAlias}`);
    assert.equal(entity.status, status);
  },
);

Then("el sistema rechaza la operación por anticipación insuficiente", function (this: SmoothFlowWorld) {
  assert.ok(this.lastError instanceof ForbiddenError, "Se esperaba ForbiddenError");
});

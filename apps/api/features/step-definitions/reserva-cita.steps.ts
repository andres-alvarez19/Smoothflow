import assert from "node:assert/strict";
import { Given, When } from "@cucumber/cucumber";
import { container } from "../../src/composition/container.js";
import type { SmoothFlowWorld } from "../support/world.js";

const appointmentUseCases = container.appointmentUseCases;

Given("que el paciente ha iniciado sesión en el portal", function (this: SmoothFlowWorld) {
  const patient = this.getPatientSession(0);
  assert.equal(patient.role, "paciente");
  assert.equal(patient.clinicId, this.clinicId);
});

Given("existen dos pacientes autenticados", function (this: SmoothFlowWorld) {
  assert.ok(this.patientSessions.length >= 2, "Se requieren dos pacientes autenticados");
  assert.equal(this.patientSessions[0].role, "paciente");
  assert.equal(this.patientSessions[1].role, "paciente");
});

When(
  "el paciente reserva el bloque {string} con el médico {string}",
  async function (
    this: SmoothFlowWorld,
    blockAlias: string,
    practitionerName: string,
  ) {
    assert.equal(practitionerName, this.practitionerName);
    const patient = this.getPatientSession(0);
    const slot = this.getBlock(blockAlias);
    this.lastResult = await appointmentUseCases.createAppointment(
      patient,
      {
        practitionerId: this.practitionerId,
        startAt: slot.startAt.toISOString(),
        endAt: slot.endAt.toISOString(),
      },
      "127.0.0.1",
    );
  },
);

When(
  "el paciente intenta reservar el bloque {string} con el médico {string}",
  async function (
    this: SmoothFlowWorld,
    blockAlias: string,
    practitionerName: string,
  ) {
    assert.equal(practitionerName, this.practitionerName);
    const patient = this.getPatientSession(0);
    const slot = this.getBlock(blockAlias);
    this.lastError = null;

    try {
      this.lastResult = await appointmentUseCases.createAppointment(
        patient,
        {
          practitionerId: this.practitionerId,
          startAt: slot.startAt.toISOString(),
          endAt: slot.endAt.toISOString(),
        },
        "127.0.0.1",
      );
    } catch (error) {
      this.lastError = error;
    }
  },
);

When(
  "ambos pacientes intentan reservar simultáneamente el bloque {string}",
  async function (this: SmoothFlowWorld, blockAlias: string) {
    const slot = this.getBlock(blockAlias);
    const request = (index: number) =>
      appointmentUseCases.createAppointment(
        this.getPatientSession(index),
        {
          practitionerId: this.practitionerId,
          startAt: slot.startAt.toISOString(),
          endAt: slot.endAt.toISOString(),
        },
        "127.0.0.1",
      );

    this.concurrentResults = await Promise.allSettled([request(0), request(1)]);
  },
);

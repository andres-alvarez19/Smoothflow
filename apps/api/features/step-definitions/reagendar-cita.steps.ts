import { When } from "@cucumber/cucumber";
import { container } from "../../src/composition/container.js";
import type { SmoothFlowWorld } from "../support/world.js";

const appointmentUseCases = container.appointmentUseCases;

When(
  "el paciente reagenda la cita {string} hacia el bloque {string}",
  async function (this: SmoothFlowWorld, appointmentAlias: string, blockAlias: string) {
    const patient = this.getPatientSession(0);
    const slot = this.getBlock(blockAlias);
    this.lastResult = await appointmentUseCases.updateAppointment(
      patient,
      this.getAppointmentId(appointmentAlias),
      {
        startAt: slot.startAt.toISOString(),
        endAt: slot.endAt.toISOString(),
        status: "reagendado",
      },
      "127.0.0.1",
    );
  },
);

When(
  "el paciente intenta reagendar la cita {string} hacia el bloque {string}",
  async function (this: SmoothFlowWorld, appointmentAlias: string, blockAlias: string) {
    const patient = this.getPatientSession(0);
    const slot = this.getBlock(blockAlias);
    this.lastError = null;

    try {
      this.lastResult = await appointmentUseCases.updateAppointment(
        patient,
        this.getAppointmentId(appointmentAlias),
        {
          startAt: slot.startAt.toISOString(),
          endAt: slot.endAt.toISOString(),
          status: "reagendado",
        },
        "127.0.0.1",
      );
    } catch (error) {
      this.lastError = error;
    }
  },
);

import assert from "node:assert/strict";
import { Then, When } from "@cucumber/cucumber";
import { findBookingConflict } from "../../src/domain/scheduling/appointment-rules.js";
import { appointmentRepository } from "../../src/infrastructure/db/repositories/appointment.repository.js";
import { pool } from "../../src/infrastructure/db/client.js";
import type { SmoothFlowWorld } from "../support/world.js";

async function countClinicAppointments(world: SmoothFlowWorld): Promise<number> {
  const result = await pool.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM "appointments" WHERE "clinic_id" = $1',
    [world.clinicId],
  );
  return result.rows[0]?.count ?? 0;
}

When(
  "el sistema verifica la disponibilidad del bloque {string}",
  async function (this: SmoothFlowWorld, blockAlias: string) {
    this.appointmentCountBeforeAction = await countClinicAppointments(this);
    const slot = this.getBlock(blockAlias);
    const candidates = await appointmentRepository.findConflicting(
      this.clinicId,
      this.practitionerId,
      slot.startAt,
      slot.endAt,
    );
    this.lastAvailability =
      findBookingConflict(candidates, slot.startAt, slot.endAt) === undefined;
  },
);

Then("el bloque {string} se reporta como disponible", function (this: SmoothFlowWorld, _blockAlias: string) {
  assert.equal(this.lastAvailability, true);
});

Then("el bloque {string} se reporta como no disponible", function (this: SmoothFlowWorld, _blockAlias: string) {
  assert.equal(this.lastAvailability, false);
});

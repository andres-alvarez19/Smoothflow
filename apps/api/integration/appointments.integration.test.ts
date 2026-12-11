import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { container } from "../src/composition/container.js";
import { db } from "../src/infrastructure/db/client.js";
import { appointments, appointmentEvents, clinics, scheduleTemplates } from "../src/infrastructure/db/schema.js";
import { appointmentRepository } from "../src/infrastructure/db/repositories/appointment.repository.js";
import { useTestClinic } from "./database.js";

const fixture = useTestClinic();
const agenda = container.appointmentUseCases;
const ip = "127.0.0.1";
let startAt: Date;
let endAt: Date;

beforeEach(async () => {
  startAt = new Date();
  startAt.setUTCDate(startAt.getUTCDate() + 2);
  startAt.setUTCHours(12, 0, 0, 0);
  endAt = new Date(startAt.getTime() + 30 * 60_000);

  await db.update(clinics).set({ timezone: "UTC" }).where(eq(clinics.id, fixture.clinicId));
  await db.insert(scheduleTemplates).values({
    practitionerId: fixture.practitionerId,
    dayOfWeek: startAt.getUTCDay(),
    startTime: "12:00",
    endTime: "12:30",
  });
});

function book(secretary = 0, patient = "P001") {
  return agenda.createAppointment(fixture.secretaries[secretary], {
    practitionerId: fixture.practitionerId,
    patientId: fixture.patients.get(patient),
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
  }, ip);
}

function availability() {
  return agenda.getAvailability(fixture.clinicId, {
    practitionerId: fixture.practitionerId,
    from: startAt.toISOString(),
    to: endAt.toISOString(),
  });
}

test("persiste la cita confirmada con sus referencias y horario", async () => {
  const created = await book();
  const rows = await db.select().from(appointments).where(eq(appointments.id, created.id));
  expect(rows).toEqual([expect.objectContaining({
    clinicId: fixture.clinicId,
    patientId: fixture.patients.get("P001"),
    practitionerId: fixture.practitionerId,
    createdByUserId: fixture.secretaries[0].id,
    status: "confirmado",
    startAt,
    endAt,
  })]);
});

test("publica un bloque disponible y lo marca reservado al confirmar una cita", async () => {
  expect(await availability()).toEqual([expect.objectContaining({
    startAt: startAt.toISOString(), endAt: endAt.toISOString(), status: "disponible",
  })]);
  const created = await book();
  expect(await availability()).toEqual([expect.objectContaining({
    status: "reservado", appointmentId: created.id,
  })]);
});

test("acepta una sola de dos reservas concurrentes para el mismo bloque", async () => {
  // Ambos casos deben observar el bloque libre antes de competir por el INSERT.
  const findConflicting = appointmentRepository.findConflicting.bind(appointmentRepository);
  let checked = 0;
  let release!: () => void;
  const bothChecked = new Promise<void>((resolve) => { release = resolve; });
  const check = vi.spyOn(appointmentRepository, "findConflicting").mockImplementation(async (...args) => {
    try {
      return await findConflicting(...args);
    } finally {
      checked += 1;
      if (checked === 2) release();
      await bothChecked;
    }
  });

  const results = await Promise.allSettled([book(), book(1, "P002")]).finally(() => {
    check.mockRestore();
  });
  const accepted = results.filter((result) => result.status === "fulfilled");
  const rejected = results.filter((result) => result.status === "rejected");
  expect(accepted).toHaveLength(1);
  expect(rejected).toEqual([expect.objectContaining({
    reason: expect.objectContaining({ code: "DOUBLE_BOOKING" }),
  })]);
  const rows = await db.select().from(appointments).where(eq(appointments.clinicId, fixture.clinicId));
  expect(rows).toEqual([expect.objectContaining({ id: accepted[0].value.id, status: "confirmado" })]);
});

test("persiste la cancelación y su evento y permite reservar el bloque de nuevo", async () => {
  const created = await book();
  await agenda.updateAppointment(fixture.secretaries[0], created.id, { status: "cancelado" }, ip);

  const rows = await db.select().from(appointments).where(eq(appointments.id, created.id));
  expect(rows).toEqual([expect.objectContaining({ status: "cancelado" })]);
  const events = await db.select().from(appointmentEvents)
    .where(eq(appointmentEvents.appointmentId, created.id));
  expect(events).toContainEqual(expect.objectContaining({
    previousStatus: "confirmado", newStatus: "cancelado",
  }));
  expect(await availability()).toEqual([expect.objectContaining({ status: "disponible" })]);
  await expect(book(1, "P002")).resolves.toMatchObject({ status: "confirmado" });
});

test("conserva la cita original cuando PostgreSQL rechaza moverla a un bloque ocupado", async () => {
  await book();
  const laterStart = new Date(endAt);
  const laterEnd = new Date(laterStart.getTime() + 30 * 60_000);
  const later = await agenda.createAppointment(fixture.secretaries[1], {
    practitionerId: fixture.practitionerId,
    patientId: fixture.patients.get("P002"),
    startAt: laterStart.toISOString(),
    endAt: laterEnd.toISOString(),
  }, ip);

  await expect(appointmentRepository.update(later.id, { startAt, endAt }))
    .rejects.toMatchObject({ code: "DOUBLE_BOOKING" });
  await expect(appointmentRepository.findById(later.id)).resolves.toMatchObject({
    startAt: laterStart,
    endAt: laterEnd,
    status: "confirmado",
  });
});

test("propaga una violación de clave foránea sin convertirla en doble reserva", async () => {
  await expect(agenda.createAppointment(fixture.secretaries[0], {
    practitionerId: fixture.practitionerId,
    patientId: randomUUID(),
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
  }, ip)).rejects.toMatchObject({ cause: { code: "23503" } });

  const rows = await db.select().from(appointments).where(eq(appointments.clinicId, fixture.clinicId));
  expect(rows).toEqual([]);
});

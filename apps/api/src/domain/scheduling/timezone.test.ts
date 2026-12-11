import { describe, expect, it } from "vitest";
import { generateSlotsFromTemplate } from "./slot-generator.js";

describe("disponibilidad al iniciar el horario de verano en Santiago", () => {
  it("omite la hora local inexistente y no devuelve bloques del día anterior", () => {
    const slots = generateSlotsFromTemplate(
      {
        dayOfWeek: 0,
        startTime: "00:00",
        endTime: "03:00",
        slotDurationMinutes: 30,
      },
      // Rango UTC que incluye el comienzo del 6 de septiembre local.
      new Date("2026-09-06T00:00:00.000Z"),
      new Date("2026-09-06T23:59:59.000Z"),
      {
        id: "prac-1",
        specialtyId: "spec-1",
        givenName: "Ana",
        familyName: "Rojas",
        specialtyName: "Medicina General",
      },
      [],
      "America/Santiago",
    );

    // El reloj salta de 23:59 del día anterior a 01:00 del 6 de septiembre.
    expect(slots.map((slot) => slot.startAt)).toEqual([
      "2026-09-06T04:00:00.000Z",
      "2026-09-06T04:30:00.000Z",
      "2026-09-06T05:00:00.000Z",
      "2026-09-06T05:30:00.000Z",
    ]);
  });
});

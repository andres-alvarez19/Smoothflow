import { describe, expect, it } from "vitest";
import { zonedTimeToUtc } from "./timezone.js";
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

describe("conversión de hora local a UTC", () => {
  it("elige la primera ocurrencia de la hora repetida al terminar el horario de verano", () => {
    expect(zonedTimeToUtc(2025, 11, 2, 1, 30, "America/New_York").toISOString())
      .toBe("2025-11-02T05:30:00.000Z");
  });

  it("rechaza un día suprimido cuando no hay una hora válida en las siguientes tres horas", () => {
    // Samoa saltó del 29 al 31 de diciembre de 2011.
    expect(() => zonedTimeToUtc(2011, 12, 30, 12, 0, "Pacific/Apia"))
      .toThrow(new RangeError("No se pudo resolver Pacific/Apia para la fecha y hora indicadas"));
  });
});


describe("zonedTimeToUtc (zona America/Santiago)", () => {
  it("convierte una hora de pared de verano (UTC-3) al instante UTC", () => {
    expect(zonedTimeToUtc(2026, 12, 10, 9, 0, "America/Santiago").toISOString()).toBe(
      "2026-12-10T12:00:00.000Z",
    );
  });

  it("convierte una hora de pared de invierno (UTC-4) al instante UTC", () => {
    expect(zonedTimeToUtc(2026, 6, 10, 9, 0, "America/Santiago").toISOString()).toBe(
      "2026-06-10T13:00:00.000Z",
    );
  });

  it("avanza al primer instante válido cuando la hora local no existe", () => {
    // 06-09-2026 00:30 no existe en Chile (los relojes pasan de 00:00 a 01:00):
    // el primer minuto válido es 01:00 local (04:00 UTC).
    const utc = zonedTimeToUtc(2026, 9, 6, 0, 30, "America/Santiago");
    expect(utc.toISOString()).toBe("2026-09-06T04:00:00.000Z");
  });
});

import { describe, expect, it } from "vitest";
import { zonedTimeToUtc } from "./timezone.js";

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

  it("avanza al primer minuto válido cuando la hora local no existe (salto de primavera)", () => {
    // 00:30 del 6 de septiembre no existe en Santiago: el reloj pasa de 00:00 a 01:00.
    const utc = zonedTimeToUtc(2026, 9, 6, 0, 30, "America/Santiago");
    expect(utc.toISOString()).toBe("2026-09-06T04:00:00.000Z");
  });
});

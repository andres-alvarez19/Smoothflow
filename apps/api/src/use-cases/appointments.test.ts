import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppointmentUseCases, type AppointmentUseCasesDeps } from "./appointments.js";
import { ConflictError, NotFoundError, ValidationError } from "../domain/errors.js";
import {
    buildAppointment,
    buildPatient,
    buildSessionUser,
    CLINIC_ID,
    PATIENT_ID,
    PRACTITIONER_ID,
} from "../test-support/builders.js";
import {
    fakeAgendaSync,
    fakeAppointmentNotifier,
    fakeAppointmentRepository,
    fakeAuditLogger,
    fakePatientRepository,
    fakePractitionerRepository,
} from "../test-support/fakes.js";

const IP = "127.0.0.1";
// Fecha fija: los tests no dependen del día en que se ejecutan.
const NOW = new Date("2026-12-01T12:00:00Z");

describe("Gestión de citas (appointments)", () => {
    let deps: AppointmentUseCasesDeps;
    let useCases: ReturnType<typeof createAppointmentUseCases>;

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(NOW);
        deps = {
            appointments: fakeAppointmentRepository(),
            patients: fakePatientRepository(),
            practitioners: fakePractitionerRepository(),
            auditLogger: fakeAuditLogger(),
            notifier: fakeAppointmentNotifier(),
            agendaSync: fakeAgendaSync(),
        };
        useCases = createAppointmentUseCases(deps);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe("UC1 - Reservar cita (paciente) / UC4 - Verificar disponibilidad", () => {
        const paciente = buildSessionUser({ id: "user-paciente", role: "paciente" });
        const input = {
            practitionerId: PRACTITIONER_ID,
            startAt: "2026-12-10T13:00:00.000Z",
            endAt: "2026-12-10T13:30:00.000Z",
        };

        beforeEach(() => {
            vi.mocked(deps.patients.findByUserId).mockResolvedValue(
                buildPatient({ userId: "user-paciente" }),
            );
            vi.mocked(deps.patients.findById).mockResolvedValue(buildPatient());
            vi.mocked(deps.appointments.create).mockResolvedValue(buildAppointment());
        });

        it("reserva un bloque disponible con estado confirmado, notifica y sincroniza la agenda", async () => {
            const dto = await useCases.createAppointment(paciente, input, IP);

            expect(deps.appointments.findConflicting).toHaveBeenCalledWith(
                CLINIC_ID,
                PRACTITIONER_ID,
                new Date(input.startAt),
                new Date(input.endAt),
            );
            expect(deps.appointments.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    clinicId: CLINIC_ID,
                    patientId: PATIENT_ID,
                    status: "confirmado",
                    createdByUserId: "user-paciente",
                }),
            );
            expect(deps.appointments.addEvent).toHaveBeenCalledWith(
                expect.objectContaining({ newStatus: "confirmado" }),
            );
            expect(deps.auditLogger.write).toHaveBeenCalledWith(
                expect.objectContaining({ action: "CREATE", resource: "appointment" }),
            );
            expect(deps.notifier.sendConfirmation).toHaveBeenCalledWith(
                "paciente@smoothflow.test",
                "reserva",
                "2026-12-10T13:00:00.000Z",
            );
            expect(deps.agendaSync.broadcastUpdate).toHaveBeenCalledWith(
                CLINIC_ID,
                expect.objectContaining({ type: "appointment:created" }),
            );
            expect(dto.status).toBe("confirmado");
            expect(dto.startAt).toBe("2026-12-10T13:00:00.000Z");
        });

        it("rechaza reservar un bloque ya ocupado (evita doble reserva)", async () => {
            vi.mocked(deps.appointments.findConflicting).mockResolvedValue([
                {
                    id: "otra-cita",
                    status: "confirmado",
                    startAt: new Date(input.startAt),
                    endAt: new Date(input.endAt),
                },
            ]);

            await expect(useCases.createAppointment(paciente, input, IP)).rejects.toMatchObject({
                code: "DOUBLE_BOOKING",
            });
            expect(deps.appointments.create).not.toHaveBeenCalled();
            expect(deps.agendaSync.broadcastUpdate).not.toHaveBeenCalled();
        });

        it("rechaza reservar un bloque bloqueado por la secretaría", async () => {
            vi.mocked(deps.appointments.findConflicting).mockResolvedValue([
                {
                    id: "bloqueo",
                    status: "bloqueado",
                    startAt: new Date("2026-12-10T12:00:00Z"),
                    endAt: new Date("2026-12-10T14:00:00Z"),
                },
            ]);

            await expect(useCases.createAppointment(paciente, input, IP)).rejects.toThrow(
                ConflictError,
            );
        });

        it("permite reservar un bloque que solo tiene una cita cancelada", async () => {
            vi.mocked(deps.appointments.findConflicting).mockResolvedValue([
                {
                    id: "cancelada",
                    status: "cancelado",
                    startAt: new Date(input.startAt),
                    endAt: new Date(input.endAt),
                },
            ]);

            await useCases.createAppointment(paciente, input, IP);

            expect(deps.appointments.create).toHaveBeenCalled();
        });

        it("rechaza reservar en una fecha pasada", async () => {
            const pasado = {
                ...input,
                startAt: "2026-11-30T13:00:00.000Z",
                endAt: "2026-11-30T13:30:00.000Z",
            };

            await expect(useCases.createAppointment(paciente, pasado, IP)).rejects.toThrow(
                ValidationError,
            );
            expect(deps.appointments.findConflicting).not.toHaveBeenCalled();
        });

        it("rechaza la reserva si el usuario no tiene ficha de paciente", async () => {
            vi.mocked(deps.patients.findByUserId).mockResolvedValue(null);

            await expect(useCases.createAppointment(paciente, input, IP)).rejects.toThrow(
                NotFoundError,
            );
        });

        it("no envía correo si el paciente no tiene email registrado", async () => {
            vi.mocked(deps.patients.findById).mockResolvedValue(buildPatient({ email: null }));

            await useCases.createAppointment(paciente, input, IP);

            expect(deps.notifier.sendConfirmation).not.toHaveBeenCalled();
            expect(deps.agendaSync.broadcastUpdate).toHaveBeenCalled();
        });
    });

    describe("UC5 - Gestionar agenda: crear cita (secretaria)", () => {
        const secretaria = buildSessionUser({ role: "secretaria" });
        const input = {
            patientId: PATIENT_ID,
            practitionerId: PRACTITIONER_ID,
            startAt: "2026-12-10T13:00:00.000Z",
            endAt: "2026-12-10T13:30:00.000Z",
            notes: "Control anual",
        };

        beforeEach(() => {
            vi.mocked(deps.appointments.create).mockResolvedValue(buildAppointment());
        });

        it("crea una cita en representación del paciente indicado", async () => {
            await useCases.createAppointment(secretaria, input, IP);

            expect(deps.appointments.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    clinicId: CLINIC_ID,
                    patientId: PATIENT_ID,
                    notes: "Control anual",
                    createdByUserId: secretaria.id,
                }),
            );
            expect(deps.patients.findByUserId).not.toHaveBeenCalled();
        });

        it("exige indicar el paciente", async () => {
            const { patientId: _omitido, ...sinPaciente } = input;

            await expect(useCases.createAppointment(secretaria, sinPaciente, IP)).rejects.toThrow(
                "patientId requerido",
            );
        });

        it("rechaza la operación si la secretaria no tiene clínica asignada", async () => {
            const sinClinica = buildSessionUser({ role: "secretaria", clinicId: null });

            await expect(useCases.createAppointment(sinClinica, input, IP)).rejects.toThrow(
                "Clínica no asignada",
            );
        });
    });
});
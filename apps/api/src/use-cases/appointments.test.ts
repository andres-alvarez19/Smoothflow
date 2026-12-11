import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppointmentUseCases, type AppointmentUseCasesDeps } from "./appointments.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../domain/errors.js";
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
    describe("UC2/UC3/UC5 - Reagendar, cancelar y modificar citas", () => {
        const secretaria = buildSessionUser({ role: "secretaria" });
        const paciente = buildSessionUser({ id: "user-paciente", role: "paciente" });
        const ID = "55555555-5555-4555-8555-555555555555";
        const NUEVO_INICIO = "2026-12-11T15:00:00.000Z";
        const NUEVO_FIN = "2026-12-11T15:30:00.000Z";

        beforeEach(() => {
            vi.mocked(deps.appointments.findById).mockResolvedValue(buildAppointment());
            vi.mocked(deps.patients.findById).mockResolvedValue(buildPatient());
            // El repositorio devuelve la cita con los cambios aplicados.
            vi.mocked(deps.appointments.update).mockImplementation(async (_id, changes) =>
                buildAppointment({ ...changes }),
            );
        });

        it("UC5: la secretaria mueve una cita a un bloque libre y se notifica el reagendamiento", async () => {
            const dto = await useCases.updateAppointment(
                secretaria,
                ID,
                { startAt: NUEVO_INICIO, endAt: NUEVO_FIN, status: "reagendado" },
                IP,
            );

            // La verificación de disponibilidad excluye la propia cita (excludeId)
            expect(deps.appointments.findConflicting).toHaveBeenCalledWith(
                CLINIC_ID,
                PRACTITIONER_ID,
                new Date(NUEVO_INICIO),
                new Date(NUEVO_FIN),
            );
            expect(deps.appointments.update).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({
                    startAt: new Date(NUEVO_INICIO),
                    endAt: new Date(NUEVO_FIN),
                    status: "reagendado",
                }),
            );
            expect(deps.appointments.addEvent).toHaveBeenCalledWith(
                expect.objectContaining({ previousStatus: "confirmado", newStatus: "reagendado" }),
            );
            expect(deps.auditLogger.write).toHaveBeenCalledWith(
                expect.objectContaining({ action: "UPDATE", metadata: { status: "reagendado" } }),
            );
            expect(deps.notifier.sendConfirmation).toHaveBeenCalledWith(
                "paciente@smoothflow.test",
                "reagendamiento",
                NUEVO_INICIO,
            );
            expect(deps.agendaSync.broadcastUpdate).toHaveBeenCalledWith(
                CLINIC_ID,
                expect.objectContaining({ type: "appointment:updated" }),
            );
            expect(dto.startAt).toBe(NUEVO_INICIO);
        });

        it("UC5: no permite mover una cita a un bloque ocupado por otra cita", async () => {
            vi.mocked(deps.appointments.findConflicting).mockResolvedValue([
                {
                    id: "otra-cita",
                    status: "confirmado",
                    startAt: new Date(NUEVO_INICIO),
                    endAt: new Date(NUEVO_FIN),
                },
            ]);

            await expect(
                useCases.updateAppointment(secretaria, ID, { startAt: NUEVO_INICIO, endAt: NUEVO_FIN }, IP),
            ).rejects.toMatchObject({ code: "DOUBLE_BOOKING" });
            expect(deps.appointments.update).not.toHaveBeenCalled();
        });

        it("UC5: no considera conflicto a la misma cita que se está moviendo", async () => {
            vi.mocked(deps.appointments.findConflicting).mockResolvedValue([
                {
                    id: ID,
                    status: "confirmado",
                    startAt: new Date(NUEVO_INICIO),
                    endAt: new Date(NUEVO_FIN),
                },
            ]);

            await useCases.updateAppointment(
                secretaria,
                ID,
                { startAt: NUEVO_INICIO, endAt: NUEVO_FIN },
                IP,
            );

            expect(deps.appointments.update).toHaveBeenCalled();
        });

        it("UC5: la secretaria cancela una cita sin verificar disponibilidad y se notifica la cancelación", async () => {
            await useCases.updateAppointment(secretaria, ID, { status: "cancelado" }, IP);

            expect(deps.appointments.findConflicting).not.toHaveBeenCalled();
            expect(deps.appointments.update).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({ status: "cancelado" }),
            );
            expect(deps.notifier.sendConfirmation).toHaveBeenCalledWith(
                "paciente@smoothflow.test",
                "cancelación",
                expect.any(String),
            );
        });

        it("UC5: modificar solo las notas mantiene horario y estado", async () => {
            await useCases.updateAppointment(secretaria, ID, { notes: "Traer exámenes" }, IP);

            expect(deps.appointments.findConflicting).not.toHaveBeenCalled();
            expect(deps.appointments.update).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({ status: "confirmado", notes: "Traer exámenes" }),
            );
        });

        it("UC5: la secretaria aprueba un reagendamiento solicitado limpiando la solicitud pendiente", async () => {
            vi.mocked(deps.appointments.findById).mockResolvedValue(
                buildAppointment({
                    pendingReschedule: { startAt: new Date(NUEVO_INICIO), endAt: new Date(NUEVO_FIN) },
                }),
            );

            await useCases.updateAppointment(
                secretaria,
                ID,
                { startAt: NUEVO_INICIO, endAt: NUEVO_FIN, status: "reagendado", pendingReschedule: null },
                IP,
            );

            expect(deps.appointments.update).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({ pendingReschedule: null, status: "reagendado" }),
            );
        });

        it("rechaza modificar una cita inexistente", async () => {
            vi.mocked(deps.appointments.findById).mockResolvedValue(null);

            await expect(
                useCases.updateAppointment(secretaria, ID, { status: "cancelado" }, IP),
            ).rejects.toThrow(NotFoundError);
        });

        it("rechaza modificar una cita de otra clínica", async () => {
            vi.mocked(deps.appointments.findById).mockResolvedValue(
                buildAppointment({ clinicId: "otra-clinica" }),
            );

            await expect(
                useCases.updateAppointment(secretaria, ID, { status: "cancelado" }, IP),
            ).rejects.toThrow(ForbiddenError);
            expect(deps.appointments.update).not.toHaveBeenCalled();
        });

        it("UC2: el paciente solicita reagendar y la cita original no se mueve hasta su aprobación", async () => {
            await useCases.updateAppointment(
                paciente,
                ID,
                { startAt: NUEVO_INICIO, endAt: NUEVO_FIN, status: "reagendado" },
                IP,
            );

            const original = buildAppointment();
            expect(deps.appointments.update).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({
                    startAt: original.startAt,
                    endAt: original.endAt,
                    status: "confirmado",
                    pendingReschedule: { startAt: new Date(NUEVO_INICIO), endAt: new Date(NUEVO_FIN) },
                }),
            );
            // Se verifica disponibilidad sobre el horario solicitado
            expect(deps.appointments.findConflicting).toHaveBeenCalledWith(
                CLINIC_ID,
                PRACTITIONER_ID,
                new Date(NUEVO_INICIO),
                new Date(NUEVO_FIN),
            );
        });

        it("UC2: rechaza la solicitud de reagendar hacia un horario ocupado", async () => {
            vi.mocked(deps.appointments.findConflicting).mockResolvedValue([
                {
                    id: "otra-cita",
                    status: "reservado",
                    startAt: new Date(NUEVO_INICIO),
                    endAt: new Date(NUEVO_FIN),
                },
            ]);

            await expect(
                useCases.updateAppointment(
                    paciente,
                    ID,
                    { startAt: NUEVO_INICIO, endAt: NUEVO_FIN, status: "reagendado" },
                    IP,
                ),
            ).rejects.toThrow(ConflictError);
        });

        it("UC3: el paciente cancela su cita con más de 24 horas de anticipación", async () => {
            await useCases.updateAppointment(paciente, ID, { status: "cancelado" }, IP);

            expect(deps.appointments.update).toHaveBeenCalledWith(
                ID,
                expect.objectContaining({ status: "cancelado" }),
            );
            expect(deps.agendaSync.broadcastUpdate).toHaveBeenCalled();
        });

        it("UC3: el paciente no puede cancelar con menos de 24 horas de anticipación", async () => {
            vi.mocked(deps.appointments.findById).mockResolvedValue(
                buildAppointment({
                    startAt: new Date("2026-12-02T10:00:00Z"), // 22 horas después de NOW
                    endAt: new Date("2026-12-02T10:30:00Z"),
                }),
            );

            await expect(
                useCases.updateAppointment(paciente, ID, { status: "cancelado" }, IP),
            ).rejects.toThrow(ForbiddenError);
            expect(deps.appointments.update).not.toHaveBeenCalled();
        });

        it("no busca paciente para notificar cuando la cita no tiene paciente asociado", async () => {
            vi.mocked(deps.appointments.findById).mockResolvedValue(
                buildAppointment({ patientId: null }),
            );

            await useCases.updateAppointment(secretaria, ID, { notes: "Sin paciente" }, IP);

            expect(deps.patients.findById).not.toHaveBeenCalled();
            expect(deps.notifier.sendConfirmation).not.toHaveBeenCalled();
        });
    });
});
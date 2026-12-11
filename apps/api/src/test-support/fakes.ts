import { vi } from "vitest";
import type { UserRepository } from "../domain/ports/user.repository.js";
import type { PatientRepository } from "../domain/ports/patient.repository.js";
import type { ClinicRepository } from "../domain/ports/clinic.repository.js";
import type { PasswordHasher } from "../domain/ports/password-hasher.port.js";
import type { AuditLogger } from "../domain/ports/audit-logger.port.js";
import type { AppointmentRepository } from "../domain/ports/appointment.repository.js";
import type { PractitionerRepository } from "../domain/ports/practitioner.repository.js";
import type { AppointmentNotifier } from "../domain/ports/appointment-notifier.port.js";
import type { AgendaSyncPort } from "../domain/ports/agenda-sync.port.js";

/**
 * Dobles de prueba de los puertos del dominio. Cada método es un vi.fn()
 * que cada test configura según el escenario (stub) y luego verifica (spy).
 * Ninguno accede a base de datos ni a servicios externos.
 */

export function fakeUserRepository(): UserRepository {
    return {
        findByEmail: vi.fn().mockResolvedValue(null),
        findById: vi.fn().mockResolvedValue(null),
        listStaff: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        markRevoked: vi.fn().mockResolvedValue(undefined),
        deleteWithReferences: vi.fn().mockResolvedValue(undefined),
    };
}

export function fakePatientRepository(): PatientRepository {
    return {
        findById: vi.fn().mockResolvedValue(null),
        findByUserId: vi.fn().mockResolvedValue(null),
        findForPortalLink: vi.fn().mockResolvedValue(null),
        existsByEmail: vi.fn().mockResolvedValue(false),
        existsByIdentifier: vi.fn().mockResolvedValue(false),
        list: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        linkPortalAccount: vi.fn().mockResolvedValue(undefined),
    };
}

export function fakeClinicRepository(): ClinicRepository {
    return {
        findFirst: vi.fn().mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111" }),
    };
}

export function fakePasswordHasher(): PasswordHasher {
    return {
        hash: vi.fn().mockResolvedValue("hash-generado"),
        verify: vi.fn().mockResolvedValue(true),
    };
}

export function fakeAuditLogger(): AuditLogger {
    return {
        write: vi.fn().mockResolvedValue(undefined),
    };
}

export function fakeAppointmentRepository(): AppointmentRepository {
    return {
        findById: vi.fn().mockResolvedValue(null),
        findConflicting: vi.fn().mockResolvedValue([]),
        findBlockingCandidates: vi.fn().mockResolvedValue([]),
        list: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        addEvent: vi.fn().mockResolvedValue(undefined),
        findPreviousStatusOfLatestRequest: vi.fn().mockResolvedValue(null),
        getAvailabilityData: vi.fn().mockResolvedValue({
            practitioners: [],
            templates: [],
            booked: [],
            timezone: "America/Santiago",
        }),
        listStatusesForDay: vi.fn().mockResolvedValue([]),
    };
}

export function fakePractitionerRepository(): PractitionerRepository {
    return {
        findById: vi.fn().mockResolvedValue(null),
        findByUserId: vi.fn().mockResolvedValue(null),
        listForClinic: vi.fn().mockResolvedValue([]),
        existsForSpecialty: vi.fn().mockResolvedValue(false),
        create: vi.fn(),
        createForStaff: vi.fn(),
    };
}

export function fakeAppointmentNotifier(): AppointmentNotifier {
    return {
        sendConfirmation: vi.fn().mockResolvedValue(undefined),
    };
}

export function fakeAgendaSync(): AgendaSyncPort {
    return {
        broadcastUpdate: vi.fn(),
        broadcastSessionRevoked: vi.fn(),
    };
}
import { vi } from "vitest";
import type { UserRepository } from "../domain/ports/user.repository.js";
import type { PatientRepository } from "../domain/ports/patient.repository.js";
import type { ClinicRepository } from "../domain/ports/clinic.repository.js";
import type { PasswordHasher } from "../domain/ports/password-hasher.port.js";
import type { AuditLogger } from "../domain/ports/audit-logger.port.js";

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
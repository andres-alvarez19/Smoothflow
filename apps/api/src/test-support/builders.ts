import type { SessionUser } from "@smoothflow/shared";
import type { AppointmentEntity, PatientEntity, UserEntity } from "../domain/entities.js";
/**
 * Builders de datos de prueba: crean entidades válidas con valores por defecto
 * y permiten sobrescribir solo los campos relevantes para cada test.
 */

export const CLINIC_ID = "11111111-1111-4111-8111-111111111111";

export function buildUser(overrides: Partial<UserEntity> = {}): UserEntity {
    return {
        id: "22222222-2222-4222-8222-222222222222",
        clinicId: CLINIC_ID,
        email: "usuario@smoothflow.test",
        passwordHash: "hash-valido",
        role: "secretaria",
        givenName: "Ana",
        familyName: "Pérez",
        active: true,
        revokedAt: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        ...overrides,
    };
}

export function buildPatient(overrides: Partial<PatientEntity> = {}): PatientEntity {
    return {
        id: "33333333-3333-4333-8333-333333333333",
        clinicId: CLINIC_ID,
        userId: null,
        givenName: "Pedro",
        familyName: "Soto",
        email: "paciente@smoothflow.test",
        phone: "+56911111111",
        identifier: "11111111-1",
        createdAt: new Date("2026-01-01T00:00:00Z"),
        ...overrides,
    };
}

export function buildSessionUser(overrides: Partial<SessionUser> = {}): SessionUser {
    return {
        id: "22222222-2222-4222-8222-222222222222",
        email: "usuario@smoothflow.test",
        role: "secretaria",
        clinicId: CLINIC_ID,
        givenName: "Ana",
        familyName: "Pérez",
        active: true,
        ...overrides,
    };
}

export const PRACTITIONER_ID = "44444444-4444-4444-8444-444444444444";
export const PATIENT_ID = "33333333-3333-4333-8333-333333333333";

export function buildAppointment(overrides: Partial<AppointmentEntity> = {}): AppointmentEntity {
    return {
        id: "55555555-5555-4555-8555-555555555555",
        clinicId: CLINIC_ID,
        patientId: PATIENT_ID,
        practitionerId: PRACTITIONER_ID,
        status: "confirmado",
        startAt: new Date("2026-12-10T13:00:00Z"),
        endAt: new Date("2026-12-10T13:30:00Z"),
        notes: null,
        pendingReschedule: null,
        createdByUserId: null,
        requestedByUserId: null,
        requestReason: null,
        reviewedByUserId: null,
        reviewNote: null,
        reviewedAt: null,
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-01T00:00:00Z"),
        ...overrides,
    };
}
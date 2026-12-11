import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPatientUseCases, type PatientUseCasesDeps } from "./patients.js";
import { ValidationError } from "../domain/errors.js";
import { buildPatient, buildSessionUser, CLINIC_ID, PATIENT_ID } from "../test-support/builders.js";
import { fakeAuditLogger, fakePatientRepository } from "../test-support/fakes.js";

const IP = "127.0.0.1";

describe("UC5 - Gestionar agenda: registro y consulta de pacientes", () => {
    let deps: PatientUseCasesDeps;
    let useCases: ReturnType<typeof createPatientUseCases>;
    const secretaria = buildSessionUser({ role: "secretaria" });
    const input = {
        givenName: "Pedro",
        familyName: "Soto",
        email: "paciente@smoothflow.test",
        phone: "+56911111111",
        identifier: "11111111-1",
    };

    beforeEach(() => {
        deps = {
            patients: fakePatientRepository(),
            auditLogger: fakeAuditLogger(),
        };
        useCases = createPatientUseCases(deps);
    });

    describe("createPatient", () => {
        it("la secretaria registra un paciente nuevo en su clínica", async () => {
            vi.mocked(deps.patients.create).mockResolvedValue(buildPatient());

            const dto = await useCases.createPatient(secretaria, input, IP);

            expect(deps.patients.create).toHaveBeenCalledWith({ clinicId: CLINIC_ID, ...input });
            expect(deps.auditLogger.write).toHaveBeenCalledWith(
                expect.objectContaining({
                    action: "CREATE",
                    resource: "patient",
                    resourceId: PATIENT_ID,
                }),
            );
            expect(dto).toMatchObject({ id: PATIENT_ID, givenName: "Pedro", hasPortalAccess: false });
        });

        it("rechaza un email ya registrado en la clínica", async () => {
            vi.mocked(deps.patients.existsByEmail).mockResolvedValue(true);

            await expect(useCases.createPatient(secretaria, input, IP)).rejects.toMatchObject({
                code: "PATIENT_EMAIL_EXISTS",
            });
            expect(deps.patients.create).not.toHaveBeenCalled();
        });

        it("rechaza un RUT ya registrado en la clínica", async () => {
            vi.mocked(deps.patients.existsByIdentifier).mockResolvedValue(true);

            await expect(useCases.createPatient(secretaria, input, IP)).rejects.toMatchObject({
                code: "PATIENT_IDENTIFIER_EXISTS",
            });
            expect(deps.patients.create).not.toHaveBeenCalled();
        });

        it("no verifica duplicados de email ni RUT cuando no se informan", async () => {
            vi.mocked(deps.patients.create).mockResolvedValue(
                buildPatient({ email: null, identifier: null }),
            );

            await useCases.createPatient(secretaria, { givenName: "Pedro", familyName: "Soto" }, IP);

            expect(deps.patients.existsByEmail).not.toHaveBeenCalled();
            expect(deps.patients.existsByIdentifier).not.toHaveBeenCalled();
        });

        it("rechaza el registro si el usuario no tiene clínica asignada", async () => {
            const sinClinica = buildSessionUser({ role: "secretaria", clinicId: null });

            await expect(useCases.createPatient(sinClinica, input, IP)).rejects.toThrow(ValidationError);
            expect(deps.patients.create).not.toHaveBeenCalled();
        });
    });

    describe("consultas", () => {
        it("lista los pacientes de la clínica", async () => {
            vi.mocked(deps.patients.list).mockResolvedValue([
                buildPatient(),
                buildPatient({ id: "otro-paciente", userId: "user-paciente" }),
            ]);

            const result = await useCases.listPatients(CLINIC_ID);

            expect(deps.patients.list).toHaveBeenCalledWith(CLINIC_ID);
            expect(result.map((p) => [p.id, p.hasPortalAccess])).toEqual([
                [PATIENT_ID, false],
                ["otro-paciente", true],
            ]);
        });

        it("obtiene un paciente por id", async () => {
            vi.mocked(deps.patients.findById).mockResolvedValue(buildPatient());

            const result = await useCases.getPatient(PATIENT_ID);

            expect(result).toMatchObject({ id: PATIENT_ID, createdAt: "2026-01-01T00:00:00.000Z" });
        });

        it("retorna null si el paciente no existe", async () => {
            expect(await useCases.getPatient("no-existe")).toBeNull();
        });

        it("busca la ficha para vincular la cuenta del portal por email y RUT", async () => {
            vi.mocked(deps.patients.findForPortalLink).mockResolvedValue(buildPatient());

            const result = await useCases.findPatientForPortalLink(
                CLINIC_ID,
                "paciente@smoothflow.test",
                "11111111-1",
            );

            expect(deps.patients.findForPortalLink).toHaveBeenCalledWith(
                CLINIC_ID,
                "paciente@smoothflow.test",
                "11111111-1",
            );
            expect(result?.id).toBe(PATIENT_ID);
        });
    });
});
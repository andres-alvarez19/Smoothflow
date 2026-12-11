import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthUseCases, type AuthUseCasesDeps } from "./auth.js";
import { AuthError, ConflictError, UnavailableError } from "../domain/errors.js";
import { buildPatient, buildUser, CLINIC_ID } from "../test-support/builders.js";
import {
    fakeAuditLogger,
    fakeClinicRepository,
    fakePasswordHasher,
    fakePatientRepository,
    fakeUserRepository,
} from "../test-support/fakes.js";

const IP = "127.0.0.1";

describe("UC13 - Autenticar usuario", () => {
    let deps: AuthUseCasesDeps;
    let auth: ReturnType<typeof createAuthUseCases>;

    beforeEach(() => {
        deps = {
            users: fakeUserRepository(),
            patients: fakePatientRepository(),
            clinics: fakeClinicRepository(),
            passwordHasher: fakePasswordHasher(),
            auditLogger: fakeAuditLogger(),
        };
        auth = createAuthUseCases(deps);
    });

    describe("loginUser", () => {
        it("inicia sesión con credenciales válidas y registra auditoría", async () => {
            const user = buildUser();
            vi.mocked(deps.users.findByEmail).mockResolvedValue(user);

            const session = await auth.loginUser(
                { email: "Usuario@SmoothFlow.test", password: "secreta123" },
                IP,
            );

            expect(deps.users.findByEmail).toHaveBeenCalledWith("usuario@smoothflow.test");
            expect(session).toMatchObject({ id: user.id, role: "secretaria", clinicId: CLINIC_ID });
            expect(session).not.toHaveProperty("passwordHash");
            expect(deps.auditLogger.write).toHaveBeenCalledWith(
                expect.objectContaining({ action: "LOGIN", userId: user.id, ipAddress: IP }),
            );
        });

        it("rechaza un email que no existe", async () => {
            await expect(
                auth.loginUser({ email: "nadie@smoothflow.test", password: "secreta123" }, IP),
            ).rejects.toThrow(AuthError);
            expect(deps.auditLogger.write).not.toHaveBeenCalled();
        });

        it("rechaza una contraseña incorrecta", async () => {
            vi.mocked(deps.users.findByEmail).mockResolvedValue(buildUser());
            vi.mocked(deps.passwordHasher.verify).mockResolvedValue(false);

            await expect(
                auth.loginUser({ email: "usuario@smoothflow.test", password: "incorrecta" }, IP),
            ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
        });

        it("rechaza una cuenta desactivada sin verificar la contraseña", async () => {
            vi.mocked(deps.users.findByEmail).mockResolvedValue(buildUser({ active: false }));

            await expect(
                auth.loginUser({ email: "usuario@smoothflow.test", password: "secreta123" }, IP),
            ).rejects.toThrow(AuthError);
            expect(deps.passwordHasher.verify).not.toHaveBeenCalled();
        });

        it("rechaza una cuenta con acceso revocado (desvinculada)", async () => {
            vi.mocked(deps.users.findByEmail).mockResolvedValue(buildUser({ revokedAt: new Date() }));

            await expect(
                auth.loginUser({ email: "usuario@smoothflow.test", password: "secreta123" }, IP),
            ).rejects.toThrow(AuthError);
        });
    });

    describe("registerPatient", () => {
        const input = {
            email: "Nuevo@SmoothFlow.test",
            password: "secreta123",
            givenName: "Pedro",
            familyName: "Soto",
            phone: "+56922222222",
            identifier: "22222222-2",
        };

        it("registra un paciente nuevo creando usuario y ficha de paciente", async () => {
            const created = buildUser({ id: "user-nuevo", role: "paciente", email: "nuevo@smoothflow.test" });
            vi.mocked(deps.users.create).mockResolvedValue(created);

            const session = await auth.registerPatient(input, IP);

            expect(deps.passwordHasher.hash).toHaveBeenCalledWith("secreta123");
            expect(deps.users.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    email: "nuevo@smoothflow.test",
                    passwordHash: "hash-generado",
                    role: "paciente",
                    clinicId: CLINIC_ID,
                }),
            );
            expect(deps.patients.create).toHaveBeenCalledWith(
                expect.objectContaining({ userId: "user-nuevo", clinicId: CLINIC_ID }),
            );
            expect(deps.auditLogger.write).toHaveBeenCalledWith(
                expect.objectContaining({ action: "REGISTER", resource: "patient" }),
            );
            expect(session.role).toBe("paciente");
        });

        it("vincula la cuenta a un paciente existente sin portal en vez de duplicarlo", async () => {
            const existing = buildPatient({ userId: null });
            vi.mocked(deps.patients.findForPortalLink).mockResolvedValue(existing);
            vi.mocked(deps.users.create).mockResolvedValue(buildUser({ id: "user-nuevo", role: "paciente" }));

            await auth.registerPatient(input, IP);

            expect(deps.patients.linkPortalAccount).toHaveBeenCalledWith(
                existing.id,
                "user-nuevo",
                expect.objectContaining({ email: "nuevo@smoothflow.test" }),
            );
            expect(deps.patients.create).not.toHaveBeenCalled();
            expect(deps.auditLogger.write).toHaveBeenCalledWith(
                expect.objectContaining({ action: "LINK", resourceId: existing.id }),
            );
        });

        it("rechaza un email ya registrado", async () => {
            vi.mocked(deps.users.findByEmail).mockResolvedValue(buildUser());

            await expect(auth.registerPatient(input, IP)).rejects.toMatchObject({
                code: "EMAIL_EXISTS",
            });
            expect(deps.users.create).not.toHaveBeenCalled();
        });

        it("rechaza el registro si el paciente ya tiene cuenta de portal", async () => {
            vi.mocked(deps.patients.findForPortalLink).mockResolvedValue(buildPatient({ userId: "otro-usuario" }));

            await expect(auth.registerPatient(input, IP)).rejects.toThrow(ConflictError);
            expect(deps.users.create).not.toHaveBeenCalled();
        });

        it("falla con servicio no disponible si no hay clínicas configuradas", async () => {
            vi.mocked(deps.clinics.findFirst).mockResolvedValue(null);

            await expect(auth.registerPatient(input, IP)).rejects.toThrow(UnavailableError);
        });
    });

    describe("getUserById", () => {
        it("retorna la sesión de un usuario activo", async () => {
            vi.mocked(deps.users.findById).mockResolvedValue(buildUser());

            const session = await auth.getUserById("22222222-2222-4222-8222-222222222222");

            expect(session?.email).toBe("usuario@smoothflow.test");
        });

        it("retorna null si el usuario no existe", async () => {
            expect(await auth.getUserById("no-existe")).toBeNull();
        });

        it("retorna null si el usuario fue desactivado o revocado (sesión inválida)", async () => {
            vi.mocked(deps.users.findById).mockResolvedValue(buildUser({ revokedAt: new Date() }));

            expect(await auth.getUserById("22222222-2222-4222-8222-222222222222")).toBeNull();
        });
    });
});
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole, UserStatus } from '@prisma/client';
import { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Response } from 'supertest';
import { AppModule } from '../src/app.module';
import {
  AuthEmailService,
  PasswordResetEmailInput,
  VerificationEmailInput,
} from '../src/modules/auth/services/auth-email.service';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { seedRbac } from '../src/modules/auth/rbac.seed';
import { configureApp } from '../src/setup-app';
import { PrismaService } from '../src/prisma/prisma.service';

class FakeAuthEmailService {
  verificationEmails: VerificationEmailInput[] = [];
  resetEmails: PasswordResetEmailInput[] = [];

  sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
    this.verificationEmails.push(input);
    return Promise.resolve();
  }

  sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
    this.resetEmails.push(input);
    return Promise.resolve();
  }

  verificationTokenFor(email: string): string {
    const emailRecord = [...this.verificationEmails].reverse().find((item) => item.to === email);
    if (!emailRecord) {
      throw new Error(`No verification email captured for ${email}`);
    }
    return emailRecord.token;
  }

  resetTokenFor(email: string): string {
    const emailRecord = [...this.resetEmails].reverse().find((item) => item.to === email);
    if (!emailRecord) {
      throw new Error(`No reset email captured for ${email}`);
    }
    return emailRecord.token;
  }
}

interface AuthUserBody {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  permissions?: string[];
  passwordHash?: unknown;
}

interface AuthSessionBody {
  user: AuthUserBody;
  csrfToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

interface RegisterBody {
  message: string;
  user: AuthUserBody;
}

interface SessionBody {
  id: string;
  current: boolean;
}

interface ErrorBody {
  message: string | string[];
  statusCode: number;
}

const TEST_PASSWORD = 'StrongPass!2026';
const NEW_PASSWORD = 'NewStrongPass!2026';
const API = '/api/v1';

describe('Authentication and authorization (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let fakeEmails: FakeAuthEmailService;
  const runId = randomUUID().slice(0, 8);
  const emailPrefix = `phase3.${Date.now()}.${runId}.`;

  const testEmail = (label: string): string => `${emailPrefix}${label}@example.test`;

  const cookieValue = (response: Response, name: string): string => {
    const headers = response.headers as Record<string, string[] | string | undefined>;
    const raw = headers['set-cookie'];
    const cookies = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const match = cookies.find((cookie) => cookie.startsWith(`${name}=`));
    if (!match) {
      throw new Error(`Cookie ${name} was not set`);
    }
    return match.split(';')[0].slice(name.length + 1);
  };

  const registerUser = async (
    label: string,
    role: 'STUDENT' | 'TEACHER' = 'STUDENT',
    password: string = TEST_PASSWORD,
  ): Promise<{ email: string; user: AuthUserBody }> => {
    const email = testEmail(label);
    const response = await request(server)
      .post(`${API}/auth/register`)
      .send({
        email,
        password,
        firstName: 'Test',
        lastName: 'User',
        role,
      })
      .expect(201);
    return { email, user: (response.body as RegisterBody).user };
  };

  const verifyRegisteredUser = async (email: string): Promise<void> => {
    const token = fakeEmails.verificationTokenFor(email);
    await request(server).post(`${API}/auth/verify-email`).send({ token }).expect(200);
  };

  const registerAndVerify = async (
    label: string,
    role: 'STUDENT' | 'TEACHER' = 'STUDENT',
    password: string = TEST_PASSWORD,
  ): Promise<{ email: string; user: AuthUserBody }> => {
    const registered = await registerUser(label, role, password);
    await verifyRegisteredUser(registered.email);
    return registered;
  };

  let simulatedClientCounter = 0;

  const nextClientIp = (): string => {
    simulatedClientCounter += 1;
    return `10.20.${Math.floor(simulatedClientCounter / 250)}.${(simulatedClientCounter % 250) + 1}`;
  };

  const loginAgent = async (email: string, password: string = TEST_PASSWORD) => {
    const agent = request.agent(server);
    const response = await agent
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email, password })
      .expect(200);
    const body = response.body as AuthSessionBody;
    return { agent, response, body, csrfToken: body.csrfToken };
  };

  const createAdminUser = async (
    label: string,
    grantSuperAdmin = true,
  ): Promise<{ id: string; email: string; password: string }> => {
    const email = testEmail(label);
    const password = TEST_PASSWORD;
    const passwordHash = await new PasswordService().hash(password);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: 'Admin',
        lastName: label,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
      select: { id: true, email: true },
    });

    if (grantSuperAdmin) {
      const role = await prisma.role.findUniqueOrThrow({
        where: { slug: 'super_admin' },
        select: { id: true },
      });
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id },
      });
    }

    return { id: user.id, email: user.email, password };
  };

  const expectNoSensitiveFields = (user: AuthUserBody): void => {
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('password');
    expect(user).not.toHaveProperty('refreshTokens');
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET ??= 'test-jwt-access-secret-that-is-at-least-32-chars';
    process.env.CSRF_SECRET ??= 'test-csrf-secret-that-is-at-least-32-chars';

    fakeEmails = new FakeAuthEmailService();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthEmailService)
      .useValue(fakeEmails)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    const expressInstance = app.getHttpAdapter().getInstance() as {
      set: (key: string, value: unknown) => void;
    };
    expressInstance.set('trust proxy', 1);
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    await seedRbac(prisma);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({
        where: { email: { startsWith: emailPrefix } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('1. registers, verifies and logs in a student with secure cookies', async () => {
    const email = testEmail('student-basic');
    const registerResponse = await request(server)
      .post(`${API}/auth/register`)
      .send({
        email,
        password: TEST_PASSWORD,
        firstName: 'Ada',
        lastName: 'Okafor',
      })
      .expect(201);

    const registered = registerResponse.body as RegisterBody;
    expect(registered.user.email).toBe(email);
    expect(registered.user.role).toBe(UserRole.STUDENT);
    expect(registered.user.status).toBe(UserStatus.PENDING_VERIFICATION);
    expectNoSensitiveFields(registered.user);

    await request(server)
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email, password: TEST_PASSWORD })
      .expect(403);

    const verificationToken = fakeEmails.verificationTokenFor(email);
    await request(server)
      .post(`${API}/auth/verify-email`)
      .send({ token: verificationToken })
      .expect(200);
    await request(server)
      .post(`${API}/auth/verify-email`)
      .send({ token: verificationToken })
      .expect(400);

    const login = await loginAgent(email);
    expect(login.body.user.email).toBe(email);
    expect(login.body.user.status).toBe(UserStatus.ACTIVE);
    expectNoSensitiveFields(login.body.user);
    expect(typeof login.csrfToken).toBe('string');

    const headers = login.response.headers as Record<string, string[] | string | undefined>;
    const setCookieHeader = headers['set-cookie'];
    const cookies = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    const accessCookie = cookies.find((cookie) => cookie.startsWith('access_token='));
    const refreshCookie = cookies.find((cookie) => cookie.startsWith('refresh_token='));
    const csrfCookie = cookies.find((cookie) => cookie.startsWith('csrf_token='));

    expect(accessCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('HttpOnly');
    expect(accessCookie).toContain('SameSite=Lax');
    expect(refreshCookie).toContain('SameSite=Lax');
    expect(csrfCookie).toBeDefined();
    expect(csrfCookie).not.toContain('HttpOnly');
    expect(cookieValue(login.response, 'access_token')).not.toBe('');

    const me = await login.agent.get(`${API}/auth/me`).expect(200);
    expect((me.body as AuthUserBody).email).toBe(email);
    expectNoSensitiveFields(me.body as AuthUserBody);

    const userMe = await login.agent.get(`${API}/users/me`).expect(200);
    expect((userMe.body as AuthUserBody).email).toBe(email);
    expectNoSensitiveFields(userMe.body as AuthUserBody);
  });

  it('2. rejects duplicate email registration and public admin registration', async () => {
    const { email } = await registerUser('duplicate');

    await request(server)
      .post(`${API}/auth/register`)
      .send({
        email: email.toUpperCase(),
        password: TEST_PASSWORD,
        firstName: 'Another',
        lastName: 'User',
      })
      .expect(409);

    const adminAttempt = await request(server)
      .post(`${API}/auth/register`)
      .send({
        email: testEmail('public-admin'),
        password: TEST_PASSWORD,
        firstName: 'Bad',
        lastName: 'Actor',
        role: UserRole.ADMIN,
      })
      .expect(400);
    expect((adminAttempt.body as ErrorBody).statusCode).toBe(400);
  });

  it('3. rejects invalid passwords without authenticating', async () => {
    const { email } = await registerAndVerify('invalid-password');

    await request(server)
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email, password: 'WrongPass!2026' })
      .expect(401);

    await request(server)
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email: testEmail('does-not-exist'), password: TEST_PASSWORD })
      .expect(401);
  });

  it('4. refreshes and rotates refresh tokens', async () => {
    const { email } = await registerAndVerify('refresh-rotation');
    const login = await loginAgent(email);
    const oldRefresh = cookieValue(login.response, 'refresh_token');
    const oldCsrf = login.csrfToken;

    const refreshed = await login.agent
      .post(`${API}/auth/refresh`)
      .set('X-CSRF-Token', oldCsrf)
      .expect(200);

    const body = refreshed.body as AuthSessionBody;
    const newRefresh = cookieValue(refreshed, 'refresh_token');
    expect(newRefresh).not.toBe(oldRefresh);
    expect(body.csrfToken).not.toBe(oldCsrf);
    expectNoSensitiveFields(body.user);

    await login.agent.get(`${API}/auth/me`).set('X-CSRF-Token', body.csrfToken).expect(200);
  });

  it('5. detects reuse of an old refresh token and revokes the token family', async () => {
    const { email } = await registerAndVerify('refresh-reuse');
    const login = await loginAgent(email);
    const oldRefresh = cookieValue(login.response, 'refresh_token');
    const oldCsrf = login.csrfToken;

    const rotated = await login.agent
      .post(`${API}/auth/refresh`)
      .set('X-CSRF-Token', oldCsrf)
      .expect(200);
    const rotatedBody = rotated.body as AuthSessionBody;
    const newRefresh = cookieValue(rotated, 'refresh_token');
    const newCsrf = rotatedBody.csrfToken;
    expect(newRefresh).not.toBe(oldRefresh);

    await request(server)
      .post(`${API}/auth/refresh`)
      .set('Cookie', [`refresh_token=${oldRefresh}`, `csrf_token=${newCsrf}`])
      .set('X-CSRF-Token', newCsrf)
      .expect(401);

    await login.agent.post(`${API}/auth/refresh`).set('X-CSRF-Token', newCsrf).expect(401);

    await login.agent.get(`${API}/auth/me`).expect(401);

    const familyTokens = await prisma.refreshToken.findMany({
      where: { user: { email } },
      select: { revokedAt: true, revokedReason: true },
    });
    expect(familyTokens.length).toBeGreaterThanOrEqual(2);
    expect(familyTokens.every((token) => token.revokedAt !== null)).toBe(true);
    expect(familyTokens.some((token) => token.revokedReason === 'REFRESH_TOKEN_REUSE')).toBe(true);
  });

  it('6. logs out and revokes the session', async () => {
    const { email } = await registerAndVerify('logout');
    const login = await loginAgent(email);
    const oldAccess = cookieValue(login.response, 'access_token');
    const oldRefresh = cookieValue(login.response, 'refresh_token');

    await login.agent.post(`${API}/auth/logout`).set('X-CSRF-Token', login.csrfToken).expect(204);

    await request(server)
      .get(`${API}/auth/me`)
      .set('Cookie', [`access_token=${oldAccess}`])
      .expect(401);

    await request(server)
      .post(`${API}/auth/refresh`)
      .set('Cookie', [`refresh_token=${oldRefresh}`, `csrf_token=${login.csrfToken}`])
      .set('X-CSRF-Token', login.csrfToken)
      .expect(401);
  });

  it('7. prevents disabled users from authenticating or using existing sessions', async () => {
    const { email, user } = await registerAndVerify('disabled');
    const login = await loginAgent(email);

    await login.agent.get(`${API}/auth/me`).expect(200);

    await prisma.user.update({
      where: { id: user.id },
      data: { status: UserStatus.DISABLED },
    });

    await login.agent.get(`${API}/auth/me`).expect(401);
    await request(server)
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email, password: TEST_PASSWORD })
      .expect(401);
  });

  it('8. prevents students from accessing admin endpoints and enforces default-deny permissions', async () => {
    const { email } = await registerAndVerify('student-admin-check');
    const student = await loginAgent(email);

    await student.agent.get(`${API}/users`).expect(403);

    const adminWithoutPermissions = await createAdminUser('admin-no-permissions', false);
    const noPermissionLogin = await loginAgent(adminWithoutPermissions.email);
    expect(noPermissionLogin.body.user.role).toBe(UserRole.ADMIN);
    expect(noPermissionLogin.body.user.permissions).toEqual([]);
    await noPermissionLogin.agent.get(`${API}/users`).expect(403);

    const superAdmin = await createAdminUser('super-admin', true);
    const superAdminLogin = await loginAgent(superAdmin.email);
    expect(superAdminLogin.body.user.permissions).toContain('users:read');
    await superAdminLogin.agent.get(`${API}/users`).expect(200);
  });

  it('9. prevents users from modifying their own roles', async () => {
    const { email, user } = await registerAndVerify('self-role');
    const student = await loginAgent(email);

    await student.agent
      .patch(`${API}/users/me`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ role: UserRole.ADMIN })
      .expect(400);

    await student.agent
      .patch(`${API}/users/${user.id}/roles`)
      .set('X-CSRF-Token', student.csrfToken)
      .send({ role: UserRole.ADMIN })
      .expect(403);

    const superAdmin = await createAdminUser('self-role-admin', true);
    const adminLogin = await loginAgent(superAdmin.email);
    await adminLogin.agent
      .patch(`${API}/users/${superAdmin.id}/roles`)
      .set('X-CSRF-Token', adminLogin.csrfToken)
      .send({ role: UserRole.STUDENT })
      .expect(403);

    const persisted = await prisma.user.findUniqueOrThrow({
      where: { id: superAdmin.id },
      select: { role: true },
    });
    expect(persisted.role).toBe(UserRole.ADMIN);
  });

  it('10. password reset invalidates existing refresh sessions and old passwords', async () => {
    const { email } = await registerAndVerify('password-reset');
    const login = await loginAgent(email);
    const oldAccess = cookieValue(login.response, 'access_token');
    const oldRefresh = cookieValue(login.response, 'refresh_token');
    const oldCsrf = login.csrfToken;

    const forgot = await request(server)
      .post(`${API}/auth/forgot-password`)
      .send({ email })
      .expect(200);
    const unknownForgot = await request(server)
      .post(`${API}/auth/forgot-password`)
      .send({ email: testEmail('unknown-recovery') })
      .expect(200);
    expect((unknownForgot.body as { message: string }).message).toBe(
      (forgot.body as { message: string }).message,
    );

    const resetToken = fakeEmails.resetTokenFor(email);
    await request(server)
      .post(`${API}/auth/reset-password`)
      .send({ token: resetToken, newPassword: NEW_PASSWORD })
      .expect(200);

    await request(server)
      .post(`${API}/auth/reset-password`)
      .send({ token: resetToken, newPassword: 'AnotherPass!2026' })
      .expect(400);

    await request(server)
      .get(`${API}/auth/me`)
      .set('Cookie', [`access_token=${oldAccess}`])
      .expect(401);

    await request(server)
      .post(`${API}/auth/refresh`)
      .set('Cookie', [`refresh_token=${oldRefresh}`, `csrf_token=${oldCsrf}`])
      .set('X-CSRF-Token', oldCsrf)
      .expect(401);

    await request(server)
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email, password: TEST_PASSWORD })
      .expect(401);

    await loginAgent(email, NEW_PASSWORD);
  });

  it('11. blocks cookie-authenticated state-changing requests with invalid CSRF tokens', async () => {
    const { email } = await registerAndVerify('csrf');
    const login = await loginAgent(email);

    await login.agent.post(`${API}/auth/logout`).expect(403);
    await login.agent
      .post(`${API}/auth/logout`)
      .set('X-CSRF-Token', 'invalid-csrf-token')
      .expect(403);
    await login.agent.get(`${API}/auth/me`).expect(200);

    await login.agent
      .post(`${API}/auth/refresh`)
      .set('X-CSRF-Token', 'invalid-csrf-token')
      .expect(403);

    await login.agent.post(`${API}/auth/logout`).set('X-CSRF-Token', login.csrfToken).expect(204);
  });

  it('12. lists and revokes user sessions', async () => {
    const { email } = await registerAndVerify('sessions');
    const first = await loginAgent(email);
    const second = await loginAgent(email);

    const listed = await first.agent.get(`${API}/users/me/sessions`).expect(200);
    const sessions = listed.body as SessionBody[];
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((session) => session.current)).toHaveLength(1);

    const currentSession = sessions.find((session) => session.current);
    expect(currentSession).toBeDefined();
    const otherSession = sessions.find((session) => !session.current);
    expect(otherSession).toBeDefined();

    await first.agent
      .delete(`${API}/users/me/sessions/${otherSession!.id}`)
      .set('X-CSRF-Token', first.csrfToken)
      .expect(204);

    const activeSessions = await first.agent.get(`${API}/users/me/sessions`).expect(200);
    expect(activeSessions.body as SessionBody[]).toHaveLength(1);
    await second.agent.get(`${API}/auth/me`).expect(401);
    await first.agent.get(`${API}/auth/me`).expect(200);

    await first.agent
      .delete(`${API}/users/me/sessions/${currentSession!.id}`)
      .set('X-CSRF-Token', first.csrfToken)
      .expect(204);
    await first.agent.get(`${API}/auth/me`).expect(401);
  });

  it('13. lets unverified teachers submit verification and become discoverable after approval', async () => {
    const { email } = await registerAndVerify('teacher-pending', 'TEACHER');
    const teacherLogin = await loginAgent(email);
    const profileResponse = await teacherLogin.agent.get(`${API}/teachers/me`).expect(200);
    const teacherProfileId = (profileResponse.body as { id: string }).id;
    await teacherLogin.agent
      .post(`${API}/teachers/me/documents`)
      .set('X-CSRF-Token', teacherLogin.csrfToken)
      .field('documentType', 'IDENTITY')
      .attach('file', Buffer.from('%PDF-1.7\nidentity test fixture'), {
        filename: 'identity.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    await teacherLogin.agent
      .post(`${API}/teachers/me/verification`)
      .set('X-CSRF-Token', teacherLogin.csrfToken)
      .send({
        legalName: 'Test Teacher',
        identityDocumentType: 'NATIONAL_ID',
        identityCountry: 'Nigeria',
      })
      .expect(201);

    const superAdmin = await createAdminUser('teacher-reviewer', true);
    const adminLogin = await loginAgent(superAdmin.email);

    await adminLogin.agent
      .patch(`${API}/admin/teachers/${teacherProfileId}/review`)
      .set('X-CSRF-Token', adminLogin.csrfToken)
      .send({ action: 'APPROVE' })
      .expect(200);

    await teacherLogin.agent.get(`${API}/teachers/me`).expect(200);
    await request(server).get(`${API}/teachers/${teacherProfileId}`).expect(200);
    await loginAgent(email);
  });

  it('14. changes password and revokes all sessions', async () => {
    const { email } = await registerAndVerify('change-password');
    const login = await loginAgent(email);

    await login.agent
      .patch(`${API}/auth/change-password`)
      .set('X-CSRF-Token', login.csrfToken)
      .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
      .expect(200);

    await login.agent.get(`${API}/auth/me`).expect(401);
    await request(server)
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextClientIp())
      .send({ email, password: TEST_PASSWORD })
      .expect(401);
    await loginAgent(email, NEW_PASSWORD);
  });

  it('15. rate limits password recovery requests', async () => {
    const email = testEmail('forgot-rate-limit');
    let rateLimited = false;

    for (let attempt = 0; attempt < 15; attempt += 1) {
      const response = await request(server).post(`${API}/auth/forgot-password`).send({ email });
      if (response.status === 429) {
        rateLimited = true;
        break;
      }
      expect(response.status).toBe(200);
    }

    expect(rateLimited).toBe(true);
  });
});

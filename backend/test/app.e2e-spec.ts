import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server } from 'node:http';
import request from 'supertest';

interface HealthBody {
  status: string;
  service: string;
  timestamp: string;
}

describe('Application (e2e)', () => {
  let app: INestApplication;
  let server: Server;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    if (!process.env.DATABASE_URL) {
      // The health endpoint does not query the database, so an unreachable test URL is sufficient.
      process.env.DATABASE_URL =
        'postgresql://postgres:postgres@localhost:5432/examprep_test?schema=public';
    }
    process.env.JWT_ACCESS_SECRET ??= 'test-jwt-access-secret-that-is-at-least-32-chars';
    process.env.CSRF_SECRET ??= 'test-csrf-secret-that-is-at-least-32-chars';

    const { AppModule } = await import('../src/app.module');
    const { configureApp } = await import('../src/setup-app');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns ok', async () => {
    const response = await request(server).get('/api/v1/health').expect(200);
    const body = response.body as HealthBody;

    expect(body).toMatchObject({
      status: 'ok',
      service: 'examprep-api',
    });
    expect(typeof body.timestamp).toBe('string');
  });

  it('serves Swagger documentation at /api/docs', async () => {
    await request(server).get('/api/docs').expect(200);
  });
});

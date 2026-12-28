import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json } from 'express';

type RawBodyRequest = { rawBody?: Buffer };

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const apiPrefix = config.get<string>('app.apiPrefix', 'api/v1');
  const corsOrigin = config.get<string>('app.corsOrigin', 'http://localhost:3000');
  const allowedOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  app.setGlobalPrefix(apiPrefix);
  app.use(
    json({
      limit: '2mb',
      verify: (req, _res, buffer) => {
        (req as unknown as RawBodyRequest).rawBody = Buffer.from(buffer);
      },
    }),
  );
  app.use(cookieParser());
  app.enableCors({
    origin: allowedOrigins.length <= 1 ? (allowedOrigins[0] ?? false) : allowedOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Idempotency-Key'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('ExamPrepOnline API')
    .setDescription(
      'REST API documentation for ExamPrepOnline. Browser clients authenticate with HttpOnly cookies set by /auth/login; state-changing cookie-authenticated requests must include the X-CSRF-Token header matching the csrf_token cookie.',
    )
    .setVersion('1.0')
    .addCookieAuth('access_token', { type: 'apiKey', in: 'cookie' }, 'access_token')
    .addCookieAuth('refresh_token', { type: 'apiKey', in: 'cookie' }, 'refresh_token')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);
}

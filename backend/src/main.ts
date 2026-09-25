import 'reflect-metadata';

import {
  BadRequestException,
  Logger,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import compression from 'compression';
import helmet from 'helmet';

import { AppModule } from './app.module';
import {
  GlobalHttpExceptionFilter,
} from './common/http-exception.filter';


function validationFieldErrors(
  errors: ValidationError[],
  prefix = '',
): Record<string, string> {
  const result:
    Record<string, string> = {};

  for (const error of errors) {
    const field =
      prefix
        ? `${prefix}.${error.property}`
        : error.property;

    const constraints =
      error.constraints
        ? Object.values(
            error.constraints,
          )
        : [];

    if (constraints.length > 0) {
      result[field] =
        constraints[0];
    }

    if (
      error.children &&
      error.children.length > 0
    ) {
      Object.assign(
        result,
        validationFieldErrors(
          error.children,
          field,
        ),
      );
    }
  }

  return result;
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    // Required by provider webhook signature verification.
    // Nest keeps req.rawBody while continuing to parse JSON normally.
    rawBody: true,
  });

  const configService = app.get(ConfigService);

  // All routes begin with /api/v1
  app.setGlobalPrefix('api/v1');

  app.use(helmet());
  app.use(compression());

  const configuredOrigins = configService
    .get<string>('CORS_ORIGINS')
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin:
      configuredOrigins && configuredOrigins.length > 0
        ? configuredOrigins
        : [
            'http://localhost:3000',
            'http://localhost:19006',
            'http://localhost:8081',
          ],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.useGlobalFilters(
    new GlobalHttpExceptionFilter(),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      exceptionFactory: (
        errors: ValidationError[],
      ) =>
        new BadRequestException({
          code: 'VALIDATION_ERROR',
          message:
            'Some fields need attention.',
          fieldErrors:
            validationFieldErrors(
              errors,
            ),
        }),
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('CareTake API')
    .setDescription('CareTake platform API')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Auth')
    .addTag('Client')
    .addTag('Caretaker')
    .addTag('Manager')
    .addTag('Admin')
    .addTag('Bookings')
    .addTag('Sessions')
    .addTag('Contracts')
    .addTag('Payments')
    .build();

  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);

  SwaggerModule.setup('api/v1/docs', app, swaggerDocument, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = configService.get<number>('PORT') ?? 3000;

  await app.listen(port, '0.0.0.0');

  logger.log(`CareTake API running on port ${port}`);
  logger.log(`Swagger available at /api/v1/docs`);
}

bootstrap().catch((error: unknown) => {
  console.error('CARETAKE STARTUP ERROR:');

  if (error instanceof Error) {
    console.error(error.stack ?? error.message);
  } else {
    console.error(error);
  }

  process.exit(1);
});
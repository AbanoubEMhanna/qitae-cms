import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global validation pipe — auto-validates DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global exception filter — consistent error responses
  app.useGlobalFilters(new AllExceptionsFilter());

  // ── Swagger / OpenAPI ───────────────────────────────────
  const config = new DocumentBuilder()
    .setTitle('Qitae CMS API')
    .setDescription(
      'Editorial content management service with role-based workflow.\n\n' +
        '## Authentication\n' +
        'Pass the **x-user-id** header with a valid user UUID on every request.\n\n' +
        '## Roles\n' +
        '| Role | Permissions |\n' +
        '|------|------------|\n' +
        '| **Admin** | Full access — CRUD, approve, delete |\n' +
        '| **Editor** | Create, update own drafts, submit for review |\n' +
        '| **Reviewer** | View in-review/published content, approve |\n\n' +
        '## Content Workflow\n' +
        '`Draft` → `In Review` → `Published`',
    )
    .setVersion('1.0')
    .addApiKey(
      {
        type: 'apiKey',
        name: 'x-user-id',
        in: 'header',
        description: 'User UUID for mock authentication',
      },
      'x-user-id',
    )
    .addTag('Content', 'CRUD and workflow operations for editorial content')
    .addTag('Health', 'Application health check')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      filter: true,
      showRequestDuration: true,
    },
  });

  const port = process.env.PORT || 3000;
  await app.listen(port);

  Logger.log(`🚀 Qitae CMS running on http://localhost:${port}`, 'Bootstrap');
  Logger.log(
    `📖 Swagger docs at http://localhost:${port}/api/docs`,
    'Bootstrap',
  );
}
bootstrap();

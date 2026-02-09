import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { AllExceptionsFilter } from '../../src/common/filters/http-exception.filter';
import { User } from '../../src/users/user.entity';
import { Role } from '../../src/common/enums/role.enum';

export interface TestUsers {
  adminId: string;
  editorId: string;
  editor2Id: string;
  reviewerId: string;
}

/**
 * Creates and configures a NestJS test application.
 * Includes global pipes, filters, and database seeding.
 */
export async function createTestApp(): Promise<{
  app: INestApplication;
  users: TestUsers;
}> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();

  // Apply same configuration as production
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  await app.init();

  // Seed test users
  const dataSource = moduleFixture.get(DataSource);
  const userRepo = dataSource.getRepository(User);

  // Clean slate - drop and recreate schema
  await dataSource.synchronize(true);

  const admin = await userRepo.save({
    name: 'Admin User',
    email: 'admin@qitae.test',
    role: Role.ADMIN,
  });

  const editor = await userRepo.save({
    name: 'Editor One',
    email: 'editor1@qitae.test',
    role: Role.EDITOR,
  });

  const editor2 = await userRepo.save({
    name: 'Editor Two',
    email: 'editor2@qitae.test',
    role: Role.EDITOR,
  });

  const reviewer = await userRepo.save({
    name: 'Reviewer User',
    email: 'reviewer@qitae.test',
    role: Role.REVIEWER,
  });

  return {
    app,
    users: {
      adminId: admin.id,
      editorId: editor.id,
      editor2Id: editor2.id,
      reviewerId: reviewer.id,
    },
  };
}

/**
 * Closes the test application and cleans up resources.
 */
export async function closeTestApp(app: INestApplication): Promise<void> {
  if (app) {
    await app.close();
  }
}

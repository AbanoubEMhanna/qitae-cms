import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';

describe('Authentication (e2e)', () => {
  let app: INestApplication;
  let users: TestUsers;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    users = testApp.users;
  }, 30_000);

  afterAll(async () => {
    await closeTestApp(app);
  });

  describe('Missing Authentication', () => {
    it('should reject requests without x-user-id header', () => {
      return request(app.getHttpServer()).get('/content').expect(401);
    });

    it('should return proper error message for missing header', () => {
      return request(app.getHttpServer())
        .get('/content')
        .expect(401)
        .expect((res) => {
          expect(res.body).toHaveProperty('statusCode', 401);
          expect(res.body).toHaveProperty('message');
        });
    });
  });

  describe('Invalid Authentication', () => {
    it('should reject requests with invalid user UUID', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', '00000000-0000-0000-0000-000000000000')
        .expect(401);
    });

    it('should reject requests with malformed UUID', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', 'not-a-uuid')
        .expect(500); // TypeORM throws error for invalid UUID format
    });
  });

  describe('Valid Authentication', () => {
    it('should accept requests with valid admin user ID', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.adminId)
        .expect(200);
    });

    it('should accept requests with valid editor user ID', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.editorId)
        .expect(200);
    });

    it('should accept requests with valid reviewer user ID', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.reviewerId)
        .expect(200);
    });
  });
});

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';
import { Sector } from '../../src/common/enums/sector.enum';

describe('Content Validation (e2e)', () => {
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

  describe('Title Validation', () => {
    it('should reject empty title', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: '',
          body: 'Valid body content',
          sector: Sector.TECHNOLOGY,
        })
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('title'),
            ]),
          );
        });
    });

    it('should reject title shorter than 3 characters', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'AB',
          body: 'Valid body content',
          sector: Sector.TECHNOLOGY,
        })
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('title must be longer than or equal to 3 characters'),
            ]),
          );
        });
    });

    it('should reject missing title', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          body: 'Valid body content',
          sector: Sector.TECHNOLOGY,
        })
        .expect(400);
    });

    it('should accept valid title', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Valid Title',
          body: 'Valid body content',
          sector: Sector.TECHNOLOGY,
        })
        .expect(201);
    });
  });

  describe('Body Validation', () => {
    it('should reject empty body', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Valid Title',
          body: '',
          sector: Sector.TECHNOLOGY,
        })
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('body'),
            ]),
          );
        });
    });

    it('should reject missing body', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Valid Title',
          sector: Sector.TECHNOLOGY,
        })
        .expect(400);
    });

    it('should accept long body content', () => {
      const longBody = 'A'.repeat(10000);
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Long Body Test',
          body: longBody,
          sector: Sector.TECHNOLOGY,
        })
        .expect(201);
    });
  });

  describe('Sector Validation', () => {
    it('should reject invalid sector', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Valid Title',
          body: 'Valid body content',
          sector: 'invalid_sector',
        })
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('sector'),
            ]),
          );
        });
    });

    it('should reject missing sector', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Valid Title',
          body: 'Valid body content',
        })
        .expect(400);
    });

    it('should accept all valid sectors', async () => {
      const validSectors = [
        Sector.TECHNOLOGY,
        Sector.FINANCE,
        Sector.HEALTHCARE,
        Sector.EDUCATION,
        Sector.ENERGY,
        Sector.GOVERNMENT,
        Sector.OTHER,
      ];

      for (const sector of validSectors) {
        await request(app.getHttpServer())
          .post('/content')
          .set('x-user-id', users.editorId)
          .send({
            title: `Article for ${sector}`,
            body: 'Valid body content',
            sector,
          })
          .expect(201);
      }
    });
  });

  describe('Unknown Fields', () => {
    it('should reject unknown fields in create request', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Valid Title',
          body: 'Valid body content',
          sector: Sector.TECHNOLOGY,
          hackerField: 'malicious data',
          anotherBadField: 123,
        })
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('should not exist'),
            ]),
          );
        });
    });

    it('should reject unknown fields in update request', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Test Article',
          body: 'Test body',
          sector: Sector.FINANCE,
        });

      return request(app.getHttpServer())
        .patch(`/content/${createRes.body.id}`)
        .set('x-user-id', users.editorId)
        .send({
          title: 'Updated Title',
          unknownField: 'should fail',
        })
        .expect(400);
    });
  });

  describe('Multiple Validation Errors', () => {
    it('should return all validation errors at once', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: '',
          body: '',
          sector: 'invalid',
        })
        .expect(400)
        .expect((res) => {
          expect(Array.isArray(res.body.message)).toBe(true);
          expect(res.body.message.length).toBeGreaterThan(1);
        });
    });
  });

  describe('Update Validation', () => {
    let contentId: string;

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Original Title',
          body: 'Original body',
          sector: Sector.TECHNOLOGY,
        });
      contentId = res.body.id;
    });

    it('should reject invalid sector in update', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .send({
          sector: 'invalid_sector',
        })
        .expect(400);
    });

    it('should reject empty title in update', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .send({
          title: '',
        })
        .expect(400);
    });

    it('should accept partial valid updates', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .send({
          title: 'Updated Title Only',
        })
        .expect(200);
    });
  });

  describe('UUID Validation', () => {
    it('should reject invalid UUID in GET request', () => {
      return request(app.getHttpServer())
        .get('/content/not-a-uuid')
        .set('x-user-id', users.editorId)
        .expect(400);
    });

    it('should reject invalid UUID in PATCH request', () => {
      return request(app.getHttpServer())
        .patch('/content/invalid-uuid')
        .set('x-user-id', users.editorId)
        .send({ title: 'Test' })
        .expect(400);
    });

    it('should reject invalid UUID in DELETE request', () => {
      return request(app.getHttpServer())
        .delete('/content/bad-uuid')
        .set('x-user-id', users.adminId)
        .expect(400);
    });

    it('should return 404 for valid UUID that does not exist', () => {
      return request(app.getHttpServer())
        .get('/content/00000000-0000-0000-0000-000000000001')
        .set('x-user-id', users.adminId)
        .expect(404);
    });
  });
});

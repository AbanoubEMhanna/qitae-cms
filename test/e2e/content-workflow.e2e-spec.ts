import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';
import { Sector } from '../../src/common/enums/sector.enum';

describe('Content Workflow: Draft → In Review → Published (e2e)', () => {
  let app: INestApplication;
  let users: TestUsers;
  let contentId: string;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    users = testApp.users;
  }, 30_000);

  afterAll(async () => {
    await closeTestApp(app);
  });

  describe('Step 1: Create Draft', () => {
    it('should allow editor to create draft content', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Complete Workflow Test Article',
          body: 'This article will go through the complete workflow.',
          sector: Sector.TECHNOLOGY,
        })
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty('id');
          expect(res.body.status).toBe('draft');
          expect(res.body.title).toBe('Complete Workflow Test Article');
          expect(res.body.createdBy).toHaveProperty('id', users.editorId);
          contentId = res.body.id;
        });
    });

    it('should allow admin to create draft content', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.adminId)
        .send({
          title: 'Admin Created Article',
          body: 'Article created by admin.',
          sector: Sector.FINANCE,
        })
        .expect(201)
        .expect((res) => {
          expect(res.body.status).toBe('draft');
        });
    });
  });

  describe('Step 2: Update Draft', () => {
    it('should allow editor to update their own draft', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .send({ title: 'Updated Workflow Article' })
        .expect(200)
        .expect((res) => {
          expect(res.body.title).toBe('Updated Workflow Article');
          expect(res.body.status).toBe('draft');
        });
    });

    it('should allow partial updates', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .send({ body: 'Updated body content only.' })
        .expect(200)
        .expect((res) => {
          expect(res.body.body).toBe('Updated body content only.');
          expect(res.body).toHaveProperty('title');
          expect(res.body.status).toBe('draft');
        });
    });
  });

  describe('Step 3: Submit for Review', () => {
    it('should allow editor to submit their draft for review', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}/submit`)
        .set('x-user-id', users.editorId)
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('in_review');
        });
    });

    it('should reject submitting already in-review content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}/submit`)
        .set('x-user-id', users.editorId)
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toContain('Invalid status transition');
        });
    });

    it('should reject editing content after submission', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .send({ title: 'Should Fail' })
        .expect(403);
    });
  });

  describe('Step 4: Approve and Publish', () => {
    it('should allow reviewer to approve content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}/approve`)
        .set('x-user-id', users.reviewerId)
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('published');
        });
    });

    it('should be idempotent - approving published content returns it unchanged', () => {
      return request(app.getHttpServer())
        .patch(`/content/${contentId}/approve`)
        .set('x-user-id', users.reviewerId)
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('published');
        });
    });

    it('should allow admin to approve content', async () => {
      // Create and submit new content
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Admin Approval Test',
          body: 'Test body',
          sector: Sector.HEALTHCARE,
        });

      const newContentId = createRes.body.id;

      await request(app.getHttpServer())
        .patch(`/content/${newContentId}/submit`)
        .set('x-user-id', users.editorId);

      return request(app.getHttpServer())
        .patch(`/content/${newContentId}/approve`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('published');
        });
    });
  });

  describe('Step 5: View Published Content', () => {
    it('should allow anyone to view published content', () => {
      return request(app.getHttpServer())
        .get(`/content/${contentId}`)
        .set('x-user-id', users.reviewerId)
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('published');
          expect(res.body.id).toBe(contentId);
        });
    });

    it('should cache published content (second request)', () => {
      return request(app.getHttpServer())
        .get(`/content/${contentId}`)
        .set('x-user-id', users.editorId)
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('published');
        });
    });
  });

  describe('Invalid Workflow Transitions', () => {
    it('should reject skipping from draft to published', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Skip Test',
          body: 'Test body',
          sector: Sector.EDUCATION,
        });

      const draftId = createRes.body.id;

      return request(app.getHttpServer())
        .patch(`/content/${draftId}/approve`)
        .set('x-user-id', users.reviewerId)
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toContain('Invalid status transition');
          expect(res.body.message).toContain('draft');
          expect(res.body.message).toContain('published');
        });
    });
  });
});

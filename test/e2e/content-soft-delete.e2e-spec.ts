import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';
import { Sector } from '../../src/common/enums/sector.enum';

describe('Content Soft Delete (e2e)', () => {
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

  describe('Soft Delete Operation', () => {
    it('should allow admin to soft-delete draft content', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'To Be Deleted',
          body: 'This will be deleted',
          sector: Sector.TECHNOLOGY,
        });

      const contentId = createRes.body.id;

      return request(app.getHttpServer())
        .delete(`/content/${contentId}`)
        .set('x-user-id', users.adminId)
        .expect(204);
    });

    it('should allow admin to soft-delete in-review content', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'In Review Delete Test',
          body: 'Test body',
          sector: Sector.FINANCE,
        });

      const contentId = createRes.body.id;

      await request(app.getHttpServer())
        .patch(`/content/${contentId}/submit`)
        .set('x-user-id', users.editorId);

      return request(app.getHttpServer())
        .delete(`/content/${contentId}`)
        .set('x-user-id', users.adminId)
        .expect(204);
    });

    it('should allow admin to soft-delete published content', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Published Delete Test',
          body: 'Test body',
          sector: Sector.HEALTHCARE,
        });

      const contentId = createRes.body.id;

      await request(app.getHttpServer())
        .patch(`/content/${contentId}/submit`)
        .set('x-user-id', users.editorId);

      await request(app.getHttpServer())
        .patch(`/content/${contentId}/approve`)
        .set('x-user-id', users.reviewerId);

      return request(app.getHttpServer())
        .delete(`/content/${contentId}`)
        .set('x-user-id', users.adminId)
        .expect(204);
    });
  });

  describe('Soft Delete Effects', () => {
    let deletedContentId: string;

    beforeAll(async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Deleted Content',
          body: 'This is deleted',
          sector: Sector.ENERGY,
        });

      deletedContentId = createRes.body.id;

      await request(app.getHttpServer())
        .delete(`/content/${deletedContentId}`)
        .set('x-user-id', users.adminId);
    });

    it('should return 404 when trying to GET deleted content', () => {
      return request(app.getHttpServer())
        .get(`/content/${deletedContentId}`)
        .set('x-user-id', users.adminId)
        .expect(404);
    });

    it('should return 404 when trying to UPDATE deleted content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${deletedContentId}`)
        .set('x-user-id', users.adminId)
        .send({ title: 'Should Fail' })
        .expect(404);
    });

    it('should return 404 when trying to SUBMIT deleted content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${deletedContentId}/submit`)
        .set('x-user-id', users.adminId)
        .expect(404);
    });

    it('should return 404 when trying to APPROVE deleted content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${deletedContentId}/approve`)
        .set('x-user-id', users.reviewerId)
        .expect(404);
    });

    it('should not appear in content list', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          const ids = res.body.data.map((item: any) => item.id);
          expect(ids).not.toContain(deletedContentId);
        });
    });

    it('should allow deleting already deleted content (idempotent)', () => {
      return request(app.getHttpServer())
        .delete(`/content/${deletedContentId}`)
        .set('x-user-id', users.adminId)
        .expect(404);
    });
  });

  describe('Cache Invalidation on Delete', () => {
    it('should invalidate cache when deleting published content', async () => {
      // Create and publish content
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Cache Test Article',
          body: 'Test body',
          sector: Sector.GOVERNMENT,
        });

      const contentId = createRes.body.id;

      await request(app.getHttpServer())
        .patch(`/content/${contentId}/submit`)
        .set('x-user-id', users.editorId);

      await request(app.getHttpServer())
        .patch(`/content/${contentId}/approve`)
        .set('x-user-id', users.reviewerId);

      // Access to cache it
      await request(app.getHttpServer())
        .get(`/content/${contentId}`)
        .set('x-user-id', users.adminId)
        .expect(200);

      // Delete it
      await request(app.getHttpServer())
        .delete(`/content/${contentId}`)
        .set('x-user-id', users.adminId)
        .expect(204);

      // Should return 404 (cache invalidated)
      return request(app.getHttpServer())
        .get(`/content/${contentId}`)
        .set('x-user-id', users.adminId)
        .expect(404);
    });
  });

  describe('Delete Permissions', () => {
    it('should reject editor deleting their own content', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Editor Delete Test',
          body: 'Test body',
          sector: Sector.TECHNOLOGY,
        });

      return request(app.getHttpServer())
        .delete(`/content/${createRes.body.id}`)
        .set('x-user-id', users.editorId)
        .expect(403);
    });

    it('should reject editor deleting another editor\'s content', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editor2Id)
        .send({
          title: 'Editor 2 Content',
          body: 'Test body',
          sector: Sector.FINANCE,
        });

      return request(app.getHttpServer())
        .delete(`/content/${createRes.body.id}`)
        .set('x-user-id', users.editorId)
        .expect(403);
    });

    it('should reject reviewer deleting content', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Reviewer Delete Test',
          body: 'Test body',
          sector: Sector.HEALTHCARE,
        });

      return request(app.getHttpServer())
        .delete(`/content/${createRes.body.id}`)
        .set('x-user-id', users.reviewerId)
        .expect(403);
    });
  });

  describe('Delete Non-Existent Content', () => {
    it('should return 404 when deleting non-existent content', () => {
      return request(app.getHttpServer())
        .delete('/content/00000000-0000-0000-0000-000000000001')
        .set('x-user-id', users.adminId)
        .expect(404);
    });

    it('should return 400 for invalid UUID', () => {
      return request(app.getHttpServer())
        .delete('/content/invalid-uuid')
        .set('x-user-id', users.adminId)
        .expect(400);
    });
  });
});

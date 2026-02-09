import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';
import { Sector } from '../../src/common/enums/sector.enum';

describe('Content Role-Based Permissions (e2e)', () => {
  let app: INestApplication;
  let users: TestUsers;
  let editor1ContentId: string;
  let editor2ContentId: string;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    users = testApp.users;

    // Create content for editor 1
    const res1 = await request(app.getHttpServer())
      .post('/content')
      .set('x-user-id', users.editorId)
      .send({
        title: 'Editor 1 Article',
        body: 'Content by editor 1',
        sector: Sector.TECHNOLOGY,
      });
    editor1ContentId = res1.body.id;

    // Create content for editor 2
    const res2 = await request(app.getHttpServer())
      .post('/content')
      .set('x-user-id', users.editor2Id)
      .send({
        title: 'Editor 2 Article',
        body: 'Content by editor 2',
        sector: Sector.FINANCE,
      });
    editor2ContentId = res2.body.id;
  }, 30_000);

  afterAll(async () => {
    await closeTestApp(app);
  });

  describe('Create Permissions', () => {
    it('should allow editor to create content', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'New Article',
          body: 'Article body',
          sector: Sector.HEALTHCARE,
        })
        .expect(201);
    });

    it('should allow admin to create content', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.adminId)
        .send({
          title: 'Admin Article',
          body: 'Article body',
          sector: Sector.ENERGY,
        })
        .expect(201);
    });

    it('should reject reviewer creating content', () => {
      return request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.reviewerId)
        .send({
          title: 'Blocked Article',
          body: 'Should fail',
          sector: Sector.TECHNOLOGY,
        })
        .expect(403);
    });
  });

  describe('Update Permissions', () => {
    it('should allow editor to update their own draft', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor1ContentId}`)
        .set('x-user-id', users.editorId)
        .send({ title: 'Updated by Owner' })
        .expect(200);
    });

    it('should reject editor updating another editor\'s draft', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor2ContentId}`)
        .set('x-user-id', users.editorId)
        .send({ title: 'Hacked' })
        .expect(403)
        .expect((res) => {
          expect(res.body.message).toContain('only edit your own content');
        });
    });

    it('should allow admin to update any draft', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor1ContentId}`)
        .set('x-user-id', users.adminId)
        .send({ title: 'Admin Override' })
        .expect(200);
    });

    it('should reject reviewer updating content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor1ContentId}`)
        .set('x-user-id', users.reviewerId)
        .send({ title: 'Blocked' })
        .expect(403);
    });

    it('should reject editor updating content after submission', async () => {
      await request(app.getHttpServer())
        .patch(`/content/${editor1ContentId}/submit`)
        .set('x-user-id', users.editorId);

      return request(app.getHttpServer())
        .patch(`/content/${editor1ContentId}`)
        .set('x-user-id', users.editorId)
        .send({ title: 'Too Late' })
        .expect(403)
        .expect((res) => {
          expect(res.body.message).toContain('after submitting');
        });
    });
  });

  describe('Submit Permissions', () => {
    it('should allow editor to submit their own content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor2ContentId}/submit`)
        .set('x-user-id', users.editor2Id)
        .expect(200);
    });

    it('should reject editor submitting another editor\'s content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editor2Id)
        .send({
          title: 'Test',
          body: 'Test',
          sector: Sector.GOVERNMENT,
        });

      return request(app.getHttpServer())
        .patch(`/content/${res.body.id}/submit`)
        .set('x-user-id', users.editorId)
        .expect(403);
    });

    it('should reject reviewer submitting content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Test',
          body: 'Test',
          sector: Sector.OTHER,
        });

      return request(app.getHttpServer())
        .patch(`/content/${res.body.id}/submit`)
        .set('x-user-id', users.reviewerId)
        .expect(403);
    });

    it('should allow admin to submit any content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Admin Submit Test',
          body: 'Test',
          sector: Sector.TECHNOLOGY,
        });

      return request(app.getHttpServer())
        .patch(`/content/${res.body.id}/submit`)
        .set('x-user-id', users.adminId)
        .expect(200);
    });
  });

  describe('Approve Permissions', () => {
    it('should allow reviewer to approve content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor1ContentId}/approve`)
        .set('x-user-id', users.reviewerId)
        .expect(200);
    });

    it('should allow admin to approve content', () => {
      return request(app.getHttpServer())
        .patch(`/content/${editor2ContentId}/approve`)
        .set('x-user-id', users.adminId)
        .expect(200);
    });

    it('should reject editor approving content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Approve Test',
          body: 'Test',
          sector: Sector.FINANCE,
        });

      await request(app.getHttpServer())
        .patch(`/content/${res.body.id}/submit`)
        .set('x-user-id', users.editorId);

      return request(app.getHttpServer())
        .patch(`/content/${res.body.id}/approve`)
        .set('x-user-id', users.editorId)
        .expect(403);
    });
  });

  describe('Delete Permissions', () => {
    it('should allow admin to soft-delete content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Delete Test',
          body: 'Test',
          sector: Sector.TECHNOLOGY,
        });

      return request(app.getHttpServer())
        .delete(`/content/${res.body.id}`)
        .set('x-user-id', users.adminId)
        .expect(204);
    });

    it('should reject editor deleting content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Delete Test 2',
          body: 'Test',
          sector: Sector.FINANCE,
        });

      return request(app.getHttpServer())
        .delete(`/content/${res.body.id}`)
        .set('x-user-id', users.editorId)
        .expect(403);
    });

    it('should reject reviewer deleting content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: 'Delete Test 3',
          body: 'Test',
          sector: Sector.HEALTHCARE,
        });

      return request(app.getHttpServer())
        .delete(`/content/${res.body.id}`)
        .set('x-user-id', users.reviewerId)
        .expect(403);
    });
  });

  describe('View Permissions', () => {
    it('should allow editor to view their own content', () => {
      return request(app.getHttpServer())
        .get(`/content/${editor1ContentId}`)
        .set('x-user-id', users.editorId)
        .expect(200);
    });

    it('should reject editor viewing another editor\'s draft', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editor2Id)
        .send({
          title: 'Private Draft',
          body: 'Test',
          sector: Sector.ENERGY,
        });

      return request(app.getHttpServer())
        .get(`/content/${res.body.id}`)
        .set('x-user-id', users.editorId)
        .expect(403);
    });

    it('should allow reviewer to view in-review content', () => {
      return request(app.getHttpServer())
        .get(`/content/${editor1ContentId}`)
        .set('x-user-id', users.reviewerId)
        .expect(200);
    });

    it('should allow admin to view any content', async () => {
      const res = await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editor2Id)
        .send({
          title: 'Admin View Test',
          body: 'Test',
          sector: Sector.GOVERNMENT,
        });

      return request(app.getHttpServer())
        .get(`/content/${res.body.id}`)
        .set('x-user-id', users.adminId)
        .expect(200);
    });
  });
});

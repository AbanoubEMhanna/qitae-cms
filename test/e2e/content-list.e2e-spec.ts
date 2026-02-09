import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';
import { Sector } from '../../src/common/enums/sector.enum';
import { ContentStatus } from '../../src/common/enums/content-status.enum';

describe('Content List and Pagination (e2e)', () => {
  let app: INestApplication;
  let users: TestUsers;

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    users = testApp.users;

    // Create multiple content items for testing
    for (let i = 1; i <= 15; i++) {
      await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editorId)
        .send({
          title: `Article ${i}`,
          body: `Body content for article ${i}`,
          sector: i % 2 === 0 ? Sector.TECHNOLOGY : Sector.FINANCE,
        });
    }

    // Create some content for editor 2
    for (let i = 1; i <= 5; i++) {
      await request(app.getHttpServer())
        .post('/content')
        .set('x-user-id', users.editor2Id)
        .send({
          title: `Editor 2 Article ${i}`,
          body: `Body content`,
          sector: Sector.HEALTHCARE,
        });
    }
  }, 60_000);

  afterAll(async () => {
    await closeTestApp(app);
  });

  describe('Basic Pagination', () => {
    it('should return paginated results with default values', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body).toHaveProperty('data');
          expect(res.body).toHaveProperty('meta');
          expect(Array.isArray(res.body.data)).toBe(true);
          expect(res.body.meta).toHaveProperty('page', 1);
          expect(res.body.meta).toHaveProperty('limit', 10);
          expect(res.body.meta).toHaveProperty('total');
          expect(res.body.meta).toHaveProperty('totalPages');
        });
    });

    it('should respect custom page size', () => {
      return request(app.getHttpServer())
        .get('/content?limit=5')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.length).toBeLessThanOrEqual(5);
          expect(res.body.meta.limit).toBe(5);
        });
    });

    it('should navigate to page 2', () => {
      return request(app.getHttpServer())
        .get('/content?page=2&limit=5')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.meta.page).toBe(2);
          expect(res.body.meta.limit).toBe(5);
        });
    });

    it('should calculate total pages correctly', () => {
      return request(app.getHttpServer())
        .get('/content?limit=5')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          const { total, limit, totalPages } = res.body.meta;
          expect(totalPages).toBe(Math.ceil(total / limit));
        });
    });

    it('should reject page number less than 1', () => {
      return request(app.getHttpServer())
        .get('/content?page=0')
        .set('x-user-id', users.adminId)
        .expect(400);
    });

    it('should reject limit greater than 100', () => {
      return request(app.getHttpServer())
        .get('/content?limit=101')
        .set('x-user-id', users.adminId)
        .expect(400);
    });

    it('should reject negative limit', () => {
      return request(app.getHttpServer())
        .get('/content?limit=-5')
        .set('x-user-id', users.adminId)
        .expect(400);
    });
  });

  describe('Filtering by Status', () => {
    it('should filter by draft status', () => {
      return request(app.getHttpServer())
        .get(`/content?status=${ContentStatus.DRAFT}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.every((item: any) => item.status === 'draft')).toBe(true);
        });
    });

    it('should return empty array for published status (none exist yet)', () => {
      return request(app.getHttpServer())
        .get(`/content?status=${ContentStatus.PUBLISHED}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data).toEqual([]);
          expect(res.body.meta.total).toBe(0);
        });
    });

    it('should reject invalid status value', () => {
      return request(app.getHttpServer())
        .get('/content?status=invalid_status')
        .set('x-user-id', users.adminId)
        .expect(400);
    });
  });

  describe('Filtering by Sector', () => {
    it('should filter by technology sector', () => {
      return request(app.getHttpServer())
        .get(`/content?sector=${Sector.TECHNOLOGY}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.every((item: any) => item.sector === Sector.TECHNOLOGY)).toBe(true);
        });
    });

    it('should filter by finance sector', () => {
      return request(app.getHttpServer())
        .get(`/content?sector=${Sector.FINANCE}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.every((item: any) => item.sector === Sector.FINANCE)).toBe(true);
        });
    });

    it('should filter by healthcare sector', () => {
      return request(app.getHttpServer())
        .get(`/content?sector=${Sector.HEALTHCARE}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.every((item: any) => item.sector === Sector.HEALTHCARE)).toBe(true);
        });
    });

    it('should reject invalid sector value', () => {
      return request(app.getHttpServer())
        .get('/content?sector=invalid_sector')
        .set('x-user-id', users.adminId)
        .expect(400);
    });
  });

  describe('Combined Filters', () => {
    it('should filter by both status and sector', () => {
      return request(app.getHttpServer())
        .get(`/content?status=${ContentStatus.DRAFT}&sector=${Sector.TECHNOLOGY}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(
            res.body.data.every(
              (item: any) => item.status === 'draft' && item.sector === Sector.TECHNOLOGY,
            ),
          ).toBe(true);
        });
    });

    it('should combine filters with pagination', () => {
      return request(app.getHttpServer())
        .get(`/content?status=${ContentStatus.DRAFT}&sector=${Sector.FINANCE}&page=1&limit=3`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.length).toBeLessThanOrEqual(3);
          expect(res.body.meta.page).toBe(1);
          expect(res.body.meta.limit).toBe(3);
        });
    });
  });

  describe('Role-Based Visibility in Lists', () => {
    it('admin should see all content', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.meta.total).toBeGreaterThanOrEqual(20);
        });
    });

    it('editor should only see their own content', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.editorId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.every((item: any) => item.createdBy.id === users.editorId)).toBe(
            true,
          );
          expect(res.body.meta.total).toBe(15);
        });
    });

    it('reviewer should only see in_review and published content', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.reviewerId)
        .expect(200)
        .expect((res) => {
          expect(
            res.body.data.every(
              (item: any) => item.status === 'in_review' || item.status === 'published',
            ),
          ).toBe(true);
        });
    });
  });

  describe('Sorting', () => {
    it('should return content sorted by creation date (newest first)', () => {
      return request(app.getHttpServer())
        .get('/content?limit=5')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          const dates = res.body.data.map((item: any) => new Date(item.createdAt).getTime());
          const sortedDates = [...dates].sort((a, b) => b - a);
          expect(dates).toEqual(sortedDates);
        });
    });
  });

  describe('Empty Results', () => {
    it('should return empty array when no content matches filters', () => {
      return request(app.getHttpServer())
        .get(`/content?status=${ContentStatus.PUBLISHED}&sector=${Sector.GOVERNMENT}`)
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data).toEqual([]);
          expect(res.body.meta.total).toBe(0);
          expect(res.body.meta.totalPages).toBe(0);
        });
    });

    it('should handle page beyond available pages gracefully', () => {
      return request(app.getHttpServer())
        .get('/content?page=999')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data).toEqual([]);
        });
    });
  });

  describe('Content Includes Creator Info', () => {
    it('should include creator information in list results', () => {
      return request(app.getHttpServer())
        .get('/content')
        .set('x-user-id', users.adminId)
        .expect(200)
        .expect((res) => {
          expect(res.body.data.length).toBeGreaterThan(0);
          expect(res.body.data[0]).toHaveProperty('createdBy');
          expect(res.body.data[0].createdBy).toHaveProperty('id');
          expect(res.body.data[0].createdBy).toHaveProperty('name');
          expect(res.body.data[0].createdBy).toHaveProperty('email');
          expect(res.body.data[0].createdBy).toHaveProperty('role');
        });
    });
  });
});

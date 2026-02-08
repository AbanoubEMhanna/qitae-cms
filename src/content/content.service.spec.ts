import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { ContentService } from './content.service';
import { Content } from './entities/content.entity';
import { User } from '../users/user.entity';
import { ContentStatus } from '../common/enums/content-status.enum';
import { Sector } from '../common/enums/sector.enum';
import { Role } from '../common/enums/role.enum';

// ─── Test Helpers ────────────────────────────────────────

const mockUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'user-editor-1',
    name: 'Editor One',
    email: 'editor1@qitae.sa',
    role: Role.EDITOR,
    ...overrides,
  }) as User;

const mockContent = (overrides: Partial<Content> = {}): Content =>
  ({
    id: 'content-1',
    title: 'Test Article',
    body: 'Test body content',
    sector: Sector.TECHNOLOGY,
    status: ContentStatus.DRAFT,
    createdById: 'user-editor-1',
    createdBy: mockUser(),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  }) as Content;

// ─── Mock Repository ────────────────────────────────────

const createMockRepository = () => ({
  create: jest.fn((dto) => ({ ...dto })),
  save: jest.fn((entity) => Promise.resolve({ ...mockContent(), ...entity })),
  findOne: jest.fn(),
  softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
  createQueryBuilder: jest.fn(() => ({
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
  })),
});

const createMockEventEmitter = () => ({
  emit: jest.fn(),
});

const createMockCacheManager = () => ({
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined),
});

// ─── Test Suite ──────────────────────────────────────────

describe('ContentService', () => {
  let service: ContentService;
  let repository: ReturnType<typeof createMockRepository>;
  let eventEmitter: ReturnType<typeof createMockEventEmitter>;
  let cacheManager: ReturnType<typeof createMockCacheManager>;

  beforeEach(async () => {
    repository = createMockRepository();
    eventEmitter = createMockEventEmitter();
    cacheManager = createMockCacheManager();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContentService,
        { provide: getRepositoryToken(Content), useValue: repository },
        { provide: EventEmitter2, useValue: eventEmitter },
        { provide: CACHE_MANAGER, useValue: cacheManager },
      ],
    }).compile();

    service = module.get<ContentService>(ContentService);
  });

  // ─── CREATE ───────────────────────────────────────────

  describe('create', () => {
    it('should create a draft content', async () => {
      const user = mockUser();
      const dto = { title: 'New Article', body: 'Content body', sector: Sector.TECHNOLOGY };

      repository.findOne.mockResolvedValue(mockContent({ ...dto, createdById: user.id }));

      const result = await service.create(dto, user);

      expect(repository.create).toHaveBeenCalledWith({
        ...dto,
        status: ContentStatus.DRAFT,
        createdById: user.id,
      });
      expect(repository.save).toHaveBeenCalled();
      expect(eventEmitter.emit).toHaveBeenCalledWith('content.created', expect.any(Object));
      expect(result).toBeDefined();
    });
  });

  // ─── UPDATE PERMISSIONS ──────────────────────────────

  describe('update — permission checks', () => {
    it('should allow editor to update their own draft', async () => {
      const user = mockUser();
      const content = mockContent({ createdById: user.id, status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.update(content.id, { title: 'Updated' }, user),
      ).resolves.toBeDefined();
    });

    it('should REJECT editor updating another editor\'s draft', async () => {
      const user = mockUser({ id: 'user-editor-1' });
      const content = mockContent({ createdById: 'user-editor-2', status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.update(content.id, { title: 'Hacked' }, user),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should REJECT editor updating content after submission', async () => {
      const user = mockUser();
      const content = mockContent({
        createdById: user.id,
        status: ContentStatus.IN_REVIEW,
      });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.update(content.id, { title: 'Too Late' }, user),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should REJECT reviewer from editing content', async () => {
      const user = mockUser({ id: 'reviewer-1', role: Role.REVIEWER });
      const content = mockContent({ status: ContentStatus.IN_REVIEW });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.update(content.id, { title: 'Nope' }, user),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow admin to update any draft', async () => {
      const admin = mockUser({ id: 'admin-1', role: Role.ADMIN });
      const content = mockContent({ createdById: 'other-user', status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.update(content.id, { title: 'Admin Update' }, admin),
      ).resolves.toBeDefined();
    });
  });

  // ─── WORKFLOW TRANSITIONS ────────────────────────────

  describe('submitForReview — workflow transitions', () => {
    it('should transition Draft → In_Review', async () => {
      const user = mockUser();
      const content = mockContent({ createdById: user.id, status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      const result = await service.submitForReview(content.id, user);

      expect(result.status).toBe(ContentStatus.IN_REVIEW);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'content.status_changed',
        expect.objectContaining({
          oldStatus: ContentStatus.DRAFT,
          newStatus: ContentStatus.IN_REVIEW,
        }),
      );
    });

    it('should REJECT submitting already-in-review content', async () => {
      const user = mockUser();
      const content = mockContent({
        createdById: user.id,
        status: ContentStatus.IN_REVIEW,
      });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.submitForReview(content.id, user),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT submitting published content', async () => {
      const user = mockUser();
      const content = mockContent({
        createdById: user.id,
        status: ContentStatus.PUBLISHED,
      });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.submitForReview(content.id, user),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT reviewer from submitting content', async () => {
      const reviewer = mockUser({ id: 'reviewer-1', role: Role.REVIEWER });
      const content = mockContent({ status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.submitForReview(content.id, reviewer),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('approve — workflow transitions', () => {
    it('should transition In_Review → Published', async () => {
      const reviewer = mockUser({ id: 'reviewer-1', role: Role.REVIEWER });
      const content = mockContent({ status: ContentStatus.IN_REVIEW });
      repository.findOne.mockResolvedValue(content);

      const result = await service.approve(content.id, reviewer);

      expect(result.status).toBe(ContentStatus.PUBLISHED);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'content.status_changed',
        expect.objectContaining({
          oldStatus: ContentStatus.IN_REVIEW,
          newStatus: ContentStatus.PUBLISHED,
        }),
      );
    });

    it('should REJECT approving a draft (skipping states)', async () => {
      const reviewer = mockUser({ id: 'reviewer-1', role: Role.REVIEWER });
      const content = mockContent({ status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.approve(content.id, reviewer),
      ).rejects.toThrow(BadRequestException);
    });

    it('should be IDEMPOTENT — approving already-published returns it', async () => {
      const reviewer = mockUser({ id: 'reviewer-1', role: Role.REVIEWER });
      const content = mockContent({ status: ContentStatus.PUBLISHED });
      repository.findOne.mockResolvedValue(content);

      const result = await service.approve(content.id, reviewer);

      expect(result.status).toBe(ContentStatus.PUBLISHED);
      // No event emitted for idempotent call
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should REJECT editor from approving content', async () => {
      const editor = mockUser({ role: Role.EDITOR });
      const content = mockContent({ status: ContentStatus.IN_REVIEW });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.approve(content.id, editor),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── VISIBILITY ──────────────────────────────────────

  describe('findOne — visibility rules', () => {
    it('should REJECT editor viewing another editor\'s content', async () => {
      const user = mockUser({ id: 'user-editor-1' });
      const content = mockContent({ createdById: 'user-editor-2' });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.findOne(content.id, user),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should REJECT reviewer viewing draft content', async () => {
      const reviewer = mockUser({ id: 'reviewer-1', role: Role.REVIEWER });
      const content = mockContent({ status: ContentStatus.DRAFT });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.findOne(content.id, reviewer),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow admin to view any content', async () => {
      const admin = mockUser({ id: 'admin-1', role: Role.ADMIN });
      const content = mockContent({ createdById: 'someone-else' });
      repository.findOne.mockResolvedValue(content);

      await expect(
        service.findOne(content.id, admin),
      ).resolves.toBeDefined();
    });

    it('should throw NotFoundException for non-existent content', async () => {
      repository.findOne.mockResolvedValue(null);
      const user = mockUser();

      await expect(
        service.findOne('non-existent-id', user),
      ).rejects.toThrow(NotFoundException);
    });
  });
});

import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Content } from './entities/content.entity';
import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import { User } from '../users/user.entity';
import { ContentStatus } from '../common/enums/content-status.enum';
import { Role } from '../common/enums/role.enum';

/** Valid workflow transitions: state → allowed next states */
const VALID_TRANSITIONS: Record<ContentStatus, ContentStatus[]> = {
  [ContentStatus.DRAFT]: [ContentStatus.IN_REVIEW],
  [ContentStatus.IN_REVIEW]: [ContentStatus.PUBLISHED],
  [ContentStatus.PUBLISHED]: [],
};

/** Cache TTL for published content: 5 minutes */
const CACHE_TTL = 5 * 60 * 1000;

@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    @InjectRepository(Content)
    private readonly contentRepository: Repository<Content>,
    private readonly eventEmitter: EventEmitter2,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  // ─── Create Draft ───────────────────────────────────────

  async create(dto: CreateContentDto, user: User): Promise<Content> {
    const content = this.contentRepository.create({
      ...dto,
      status: ContentStatus.DRAFT,
      createdById: user.id,
    });

    const saved = await this.contentRepository.save(content);

    this.eventEmitter.emit('content.created', {
      contentId: saved.id,
      userId: user.id,
      userRole: user.role,
      action: 'created',
      newStatus: ContentStatus.DRAFT,
    });

    return this.findOneOrFail(saved.id);
  }

  // ─── Update Draft ───────────────────────────────────────

  async update(
    id: string,
    dto: UpdateContentDto,
    user: User,
  ): Promise<Content> {
    const content = await this.findOneOrFail(id);

    // Editors can only edit their own drafts
    if (user.role === Role.EDITOR) {
      if (content.createdById !== user.id) {
        throw new ForbiddenException('You can only edit your own content');
      }
      if (content.status !== ContentStatus.DRAFT) {
        throw new ForbiddenException(
          'Cannot edit content after submitting for review',
        );
      }
    }

    // Reviewers cannot edit content
    if (user.role === Role.REVIEWER) {
      throw new ForbiddenException('Reviewers cannot edit content');
    }

    // Admins can edit anything, but only drafts make logical sense
    if (user.role === Role.ADMIN && content.status !== ContentStatus.DRAFT) {
      throw new BadRequestException('Only draft content can be edited');
    }

    Object.assign(content, dto);
    const saved = await this.contentRepository.save(content);

    this.eventEmitter.emit('content.updated', {
      contentId: saved.id,
      userId: user.id,
      userRole: user.role,
      action: 'updated',
      changes: dto,
    });

    return this.findOneOrFail(saved.id);
  }

  // ─── Submit for Review (Draft → In_Review) ──────────────

  async submitForReview(id: string, user: User): Promise<Content> {
    const content = await this.findOneOrFail(id);

    // Editors can only submit their own drafts
    if (user.role === Role.EDITOR && content.createdById !== user.id) {
      throw new ForbiddenException('You can only submit your own content');
    }

    // Reviewers cannot submit
    if (user.role === Role.REVIEWER) {
      throw new ForbiddenException(
        'Reviewers cannot submit content for review',
      );
    }

    this.validateTransition(content.status, ContentStatus.IN_REVIEW);

    const oldStatus = content.status;
    content.status = ContentStatus.IN_REVIEW;
    const saved = await this.contentRepository.save(content);

    this.eventEmitter.emit('content.status_changed', {
      contentId: saved.id,
      userId: user.id,
      userRole: user.role,
      action: 'status_changed',
      oldStatus,
      newStatus: ContentStatus.IN_REVIEW,
    });

    return saved;
  }

  // ─── Approve / Publish (In_Review → Published) ──────────

  async approve(id: string, user: User): Promise<Content> {
    const content = await this.findOneOrFail(id);

    // Editors cannot approve
    if (user.role === Role.EDITOR) {
      throw new ForbiddenException('Editors cannot approve content');
    }

    // Idempotent: if already published, return as-is
    if (content.status === ContentStatus.PUBLISHED) {
      return content;
    }

    this.validateTransition(content.status, ContentStatus.PUBLISHED);

    const oldStatus = content.status;
    content.status = ContentStatus.PUBLISHED;
    const saved = await this.contentRepository.save(content);

    // Cache newly published content
    await this.cacheContent(saved);

    this.eventEmitter.emit('content.status_changed', {
      contentId: saved.id,
      userId: user.id,
      userRole: user.role,
      action: 'status_changed',
      oldStatus,
      newStatus: ContentStatus.PUBLISHED,
    });

    return saved;
  }

  // ─── List Content (with role-based filtering + pagination) ─

  async findAll(
    query: QueryContentDto,
    user: User,
  ): Promise<{
    data: Content[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qb = this.contentRepository.createQueryBuilder('content');
    qb.leftJoinAndSelect('content.createdBy', 'user');

    // Role-based visibility
    if (user.role === Role.EDITOR) {
      // Editors can only see their own drafts
      qb.andWhere('content.createdById = :userId', { userId: user.id });
    } else if (user.role === Role.REVIEWER) {
      // Reviewers see in_review + published content
      qb.andWhere('content.status IN (:...statuses)', {
        statuses: [ContentStatus.IN_REVIEW, ContentStatus.PUBLISHED],
      });
    }
    // Admins see everything

    // Apply filters
    if (query.status) {
      qb.andWhere('content.status = :filterStatus', {
        filterStatus: query.status,
      });
    }
    if (query.sector) {
      qb.andWhere('content.sector = :sector', { sector: query.sector });
    }

    // Pagination
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    qb.orderBy('content.createdAt', 'DESC');
    qb.skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ─── Get Single Content ────────────────────────────────

  async findOne(id: string, user: User): Promise<Content> {
    // Try cache first for published content (all roles can benefit)
    const cached = await this.getCachedContent(id);
    if (cached) {
      // Still enforce visibility on cached content
      this.enforceVisibility(cached, user);
      this.logger.debug(`Cache HIT for content ${id}`);
      return cached;
    }

    const content = await this.findOneOrFail(id);
    this.enforceVisibility(content, user);

    // Cache if published
    if (content.status === ContentStatus.PUBLISHED) {
      await this.cacheContent(content);
    }

    return content;
  }

  // ─── Soft Delete ────────────────────────────────────────

  async softDelete(id: string, user: User): Promise<void> {
    const content = await this.findOneOrFail(id);

    await this.contentRepository.softDelete(id);

    // Invalidate cache
    await this.invalidateCache(id);

    this.eventEmitter.emit('content.deleted', {
      contentId: content.id,
      userId: user.id,
      userRole: user.role,
      action: 'soft_deleted',
      oldStatus: content.status,
    });
  }

  // ─── Private Helpers ────────────────────────────────────

  private async findOneOrFail(id: string): Promise<Content> {
    const content = await this.contentRepository.findOne({
      where: { id },
      relations: ['createdBy'],
    });
    if (!content) {
      throw new NotFoundException(`Content with id '${id}' not found`);
    }
    return content;
  }

  private enforceVisibility(content: Content, user: User): void {
    if (user.role === Role.EDITOR && content.createdById !== user.id) {
      throw new ForbiddenException('You can only view your own content');
    }
    if (
      user.role === Role.REVIEWER &&
      content.status !== ContentStatus.IN_REVIEW &&
      content.status !== ContentStatus.PUBLISHED
    ) {
      throw new ForbiddenException(
        'Reviewers can only view content in review or published',
      );
    }
  }

  private validateTransition(
    currentStatus: ContentStatus,
    targetStatus: ContentStatus,
  ): void {
    const allowedTransitions = VALID_TRANSITIONS[currentStatus];
    if (!allowedTransitions.includes(targetStatus)) {
      throw new BadRequestException(
        `Invalid status transition: '${currentStatus}' → '${targetStatus}'. ` +
          `Allowed transitions from '${currentStatus}': [${allowedTransitions.join(', ') || 'none'}]`,
      );
    }
  }

  // ─── Redis Cache Helpers ────────────────────────────────

  private cacheKey(id: string): string {
    return `content:${id}`;
  }

  private async cacheContent(content: Content): Promise<void> {
    try {
      await this.cacheManager.set(
        this.cacheKey(content.id),
        JSON.stringify(content),
        CACHE_TTL,
      );
      this.logger.debug(`Cached content ${content.id} (TTL: ${CACHE_TTL}ms)`);
    } catch {
      this.logger.warn(`Failed to cache content ${content.id}`);
    }
  }

  private async getCachedContent(id: string): Promise<Content | null> {
    try {
      const cached = await this.cacheManager.get<string>(this.cacheKey(id));
      if (cached) {
        return JSON.parse(cached) as Content;
      }
    } catch {
      this.logger.warn(`Failed to read cache for content ${id}`);
    }
    return null;
  }

  private async invalidateCache(id: string): Promise<void> {
    try {
      await this.cacheManager.del(this.cacheKey(id));
      this.logger.debug(`Invalidated cache for content ${id}`);
    } catch {
      this.logger.warn(`Failed to invalidate cache for content ${id}`);
    }
  }
}

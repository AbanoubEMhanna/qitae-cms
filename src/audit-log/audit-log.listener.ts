import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AuditLogService } from './audit-log.service';

/**
 * Listens to content events and logs them asynchronously.
 * The { async: true } option ensures these handlers do NOT block
 * the main request — fulfilling the async behavior requirement.
 */
@Injectable()
export class AuditLogListener {
  private readonly logger = new Logger(AuditLogListener.name);

  constructor(private readonly auditLogService: AuditLogService) {}

  @OnEvent('content.created', { async: true })
  async handleContentCreated(payload: {
    contentId: string;
    userId: string;
    userRole: string;
    newStatus: string;
  }) {
    this.logger.log(
      `[ASYNC] Processing content.created event for ${payload.contentId}`,
    );

    await this.auditLogService.log({
      action: 'content_created',
      entityType: 'content',
      entityId: payload.contentId,
      userId: payload.userId,
      userRole: payload.userRole,
      oldValue: null,
      newValue: payload.newStatus,
    });
  }

  @OnEvent('content.updated', { async: true })
  async handleContentUpdated(payload: {
    contentId: string;
    userId: string;
    userRole: string;
    changes: Record<string, unknown>;
  }) {
    this.logger.log(
      `[ASYNC] Processing content.updated event for ${payload.contentId}`,
    );

    await this.auditLogService.log({
      action: 'content_updated',
      entityType: 'content',
      entityId: payload.contentId,
      userId: payload.userId,
      userRole: payload.userRole,
      oldValue: null,
      newValue: JSON.stringify(payload.changes),
    });
  }

  @OnEvent('content.status_changed', { async: true })
  async handleStatusChanged(payload: {
    contentId: string;
    userId: string;
    userRole: string;
    oldStatus: string;
    newStatus: string;
  }) {
    this.logger.log(
      `[ASYNC] Processing content.status_changed event for ${payload.contentId}: ` +
        `${payload.oldStatus} → ${payload.newStatus}`,
    );

    // Simulate notification delay (e.g., sending an email)
    await new Promise((resolve) => setTimeout(resolve, 100));

    await this.auditLogService.log({
      action: 'status_changed',
      entityType: 'content',
      entityId: payload.contentId,
      userId: payload.userId,
      userRole: payload.userRole,
      oldValue: payload.oldStatus,
      newValue: payload.newStatus,
    });

    this.logger.log(
      `[ASYNC] Notification simulated for status change on ${payload.contentId}`,
    );
  }

  @OnEvent('content.deleted', { async: true })
  async handleContentDeleted(payload: {
    contentId: string;
    userId: string;
    userRole: string;
    oldStatus: string;
  }) {
    this.logger.log(
      `[ASYNC] Processing content.deleted event for ${payload.contentId}`,
    );

    await this.auditLogService.log({
      action: 'content_soft_deleted',
      entityType: 'content',
      entityId: payload.contentId,
      userId: payload.userId,
      userRole: payload.userRole,
      oldValue: payload.oldStatus,
      newValue: null,
    });
  }
}

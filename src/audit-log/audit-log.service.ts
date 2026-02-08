import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  async log(entry: {
    action: string;
    entityType: string;
    entityId: string;
    userId: string;
    userRole: string;
    oldValue?: string | null;
    newValue?: string | null;
  }): Promise<AuditLog> {
    const auditLog = this.auditLogRepository.create(entry);
    const saved = await this.auditLogRepository.save(auditLog);

    this.logger.log(
      `[AUDIT] ${entry.action} | ${entry.entityType}:${entry.entityId} | ` +
        `by ${entry.userId} (${entry.userRole})` +
        (entry.oldValue ? ` | from: ${entry.oldValue}` : '') +
        (entry.newValue ? ` | to: ${entry.newValue}` : ''),
    );

    return saved;
  }
}

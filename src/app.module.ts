import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { RedisCacheModule } from './cache/redis-cache.module';
import { UsersModule } from './users/users.module';
import { ContentModule } from './content/content.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { HealthController } from './health.controller';
import { User } from './users/user.entity';
import { Content } from './content/entities/content.entity';
import { AuditLog } from './audit-log/audit-log.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME || 'qitae',
      entities: [User, Content, AuditLog],
      synchronize: true, // Auto-create tables in dev; use migrations in production
    }),
    EventEmitterModule.forRoot(),
    RedisCacheModule,
    UsersModule,
    ContentModule,
    AuditLogModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

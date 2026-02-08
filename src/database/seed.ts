import { DataSource } from 'typeorm';
import { User } from '../users/user.entity';
import { Content } from '../content/entities/content.entity';
import { AuditLog } from '../audit-log/audit-log.entity';
import { Role } from '../common/enums/role.enum';

/**
 * Seed script — creates sample users for testing.
 * Run with: npx ts-node src/database/seed.ts
 */
async function seed() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'qitae',
    entities: [User, Content, AuditLog],
    synchronize: true,
  });

  await dataSource.initialize();
  console.log('Database connected.');

  const userRepo = dataSource.getRepository(User);

  // Check if users already exist
  const existingCount = await userRepo.count();
  if (existingCount > 0) {
    console.log(`Found ${existingCount} users already. Skipping seed.`);
    await dataSource.destroy();
    return;
  }

  const users = userRepo.create([
    {
      name: 'Admin User',
      email: 'admin@qitae.sa',
      role: Role.ADMIN,
    },
    {
      name: 'Editor One',
      email: 'editor1@qitae.sa',
      role: Role.EDITOR,
    },
    {
      name: 'Editor Two',
      email: 'editor2@qitae.sa',
      role: Role.EDITOR,
    },
    {
      name: 'Reviewer User',
      email: 'reviewer@qitae.sa',
      role: Role.REVIEWER,
    },
  ]);

  const savedUsers = await userRepo.save(users);
  console.log('Seeded users:');
  savedUsers.forEach((u) =>
    console.log(`  - ${u.name} (${u.role}): ${u.id}`),
  );

  await dataSource.destroy();
  console.log('Seed completed.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

# E2E Tests

This directory contains end-to-end tests for the Qitae CMS application.

## Structure

```
test/
├── helpers/
│   └── test-setup.ts           # Shared test setup and utilities
├── e2e/
│   ├── health.e2e-spec.ts      # Health check endpoint tests
│   ├── auth.e2e-spec.ts        # Authentication tests
│   ├── content-workflow.e2e-spec.ts    # Full content workflow tests
│   ├── content-permissions.e2e-spec.ts # Role-based access control tests
│   ├── content-validation.e2e-spec.ts  # Input validation tests
│   ├── content-list.e2e-spec.ts        # List, pagination, and filtering tests
│   └── content-soft-delete.e2e-spec.ts # Soft delete functionality tests
├── jest-e2e.json               # Jest configuration for E2E tests
└── README.md                   # This file
```

## Running Tests

### Run All E2E Tests

```bash
npm run test:e2e
```

This command:
1. Starts isolated Docker services (PostgreSQL on port 5433, Redis on port 6380)
2. Runs all E2E tests
3. Tears down the services automatically

### Run Specific Test File

```bash
npm run test:e2e -- test/e2e/health.e2e-spec.ts
```

### Run Tests in Watch Mode

```bash
npm run test:e2e -- --watch
```

### Run Tests with Coverage

```bash
npm run test:e2e -- --coverage
```

## Test Organization

Each test file is **independent** and follows these principles:

### 1. Isolation
- Each test file has its own `beforeAll` and `afterAll` hooks
- Tests don't share state between files
- Database is reset for each test file

### 2. Focused Testing
- Each file tests a specific feature or concern
- Tests are grouped by functionality using `describe` blocks
- Clear, descriptive test names

### 3. Shared Setup
- Common setup logic is in `helpers/test-setup.ts`
- Reusable functions for creating test apps and seeding users
- Consistent test user creation across all files

## Test Files Overview

### health.e2e-spec.ts
Tests the `/health` endpoint:
- Returns proper health status
- Works without authentication
- Includes uptime information

### auth.e2e-spec.ts
Tests authentication:
- Missing `x-user-id` header rejection
- Invalid user ID rejection
- Valid authentication for all roles

### content-workflow.e2e-spec.ts
Tests the complete content lifecycle:
- Draft creation
- Draft updates
- Submit for review
- Approval and publishing
- Invalid workflow transitions
- Idempotent approval

### content-permissions.e2e-spec.ts
Tests role-based access control:
- Create permissions (editor, admin can; reviewer cannot)
- Update permissions (ownership checks)
- Submit permissions
- Approve permissions (reviewer, admin can; editor cannot)
- Delete permissions (admin only)
- View permissions (role-based visibility)

### content-validation.e2e-spec.ts
Tests input validation:
- Title validation (length, required)
- Body validation (required)
- Sector validation (enum values)
- Unknown field rejection
- UUID validation
- Multiple validation errors

### content-list.e2e-spec.ts
Tests listing and filtering:
- Pagination (page, limit)
- Filtering by status
- Filtering by sector
- Combined filters
- Role-based visibility in lists
- Sorting by creation date
- Empty results handling

### content-soft-delete.e2e-spec.ts
Tests soft delete functionality:
- Admin can delete any content
- Deleted content returns 404
- Deleted content excluded from lists
- Cache invalidation on delete
- Permission checks (only admin can delete)

## Test Users

Each test file has access to these pre-seeded users:

| User ID | Role | Email | Use Case |
|---------|------|-------|----------|
| `users.adminId` | admin | admin@qitae.test | Full access testing |
| `users.editorId` | editor | editor1@qitae.test | Editor 1 content |
| `users.editor2Id` | editor | editor2@qitae.test | Editor 2 content (for ownership tests) |
| `users.reviewerId` | reviewer | reviewer@qitae.test | Review and approval testing |

## Writing New Tests

To add a new E2E test file:

1. Create a new file in `test/e2e/` with the pattern `*.e2e-spec.ts`
2. Import the test setup helpers:
   ```typescript
   import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';
   ```
3. Set up the test app in `beforeAll`:
   ```typescript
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
   ```
4. Write your tests using `supertest` for HTTP requests
5. Run your tests: `npm run test:e2e -- test/e2e/your-test.e2e-spec.ts`

## Best Practices

1. **Keep tests independent**: Don't rely on state from other tests
2. **Use descriptive names**: Test names should clearly describe what they test
3. **Test one thing**: Each test should verify a single behavior
4. **Clean up**: Always close the app in `afterAll`
5. **Use proper assertions**: Verify both status codes and response bodies
6. **Test error cases**: Don't just test the happy path
7. **Avoid test interdependence**: Tests should pass in any order

## Debugging Tests

### View Test Output
```bash
npm run test:e2e -- --verbose
```

### Run Single Test
```bash
npm run test:e2e -- -t "should allow editor to create draft content"
```

### Keep Services Running
If you need to inspect the database or Redis after tests fail:
```bash
# Start services manually
docker compose -f docker-compose.test.yml up -d

# Run tests without teardown
DB_HOST=localhost DB_PORT=5433 DB_USERNAME=postgres DB_PASSWORD=postgres DB_NAME=qitae_test REDIS_HOST=localhost REDIS_PORT=6380 NODE_ENV=test npx jest --config ./test/jest-e2e.json

# Inspect database
docker exec -it qitae-test-db psql -U postgres -d qitae_test

# Clean up when done
docker compose -f docker-compose.test.yml down -v
```

## CI/CD Integration

These tests are designed to run in CI/CD pipelines:
- Tests run sequentially (`maxWorkers: 1`) to avoid conflicts
- Docker services are automatically managed
- Exit codes properly propagate for CI failure detection
- 30-second timeout per test file to prevent hanging

## Performance

- Each test file takes ~5-10 seconds to run
- Total test suite: ~1-2 minutes
- Database is reset between test files for isolation
- Tests run sequentially to avoid port conflicts and race conditions

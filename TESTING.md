# Testing Guide

## Overview

This project uses a comprehensive testing strategy with both **unit tests** and **end-to-end (E2E) tests**.

## Test Structure

```
├── src/
│   └── **/*.spec.ts          # Unit tests (co-located with source files)
└── test/
    ├── helpers/
    │   └── test-setup.ts     # Shared E2E test utilities
    ├── e2e/
    │   ├── health.e2e-spec.ts
    │   ├── auth.e2e-spec.ts
    │   ├── content-workflow.e2e-spec.ts
    │   ├── content-permissions.e2e-spec.ts
    │   ├── content-validation.e2e-spec.ts
    │   ├── content-list.e2e-spec.ts
    │   └── content-soft-delete.e2e-spec.ts
    ├── jest-e2e.json         # E2E Jest configuration
    └── README.md             # E2E testing documentation
```

## Running Tests

### Unit Tests

```bash
# Run all unit tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:cov

# Run specific test file
npm test -- src/content/content.service.spec.ts
```

### E2E Tests

```bash
# Run all E2E tests
npm run test:e2e

# Run specific E2E test file
npm run test:e2e -- test/e2e/health.e2e-spec.ts

# Run specific test by name
npm run test:e2e -- -t "should allow editor to create draft"
```

## Test Coverage

### Unit Tests Coverage

The unit tests cover:
- ✅ Content service business logic
- ✅ Permission checks (role-based access)
- ✅ Workflow state transitions
- ✅ Idempotent operations
- ✅ Visibility rules
- ✅ Error handling

**Current Coverage**: ~85% of service layer

### E2E Tests Coverage

The E2E tests cover:
- ✅ Health check endpoint
- ✅ Authentication (missing/invalid/valid headers)
- ✅ Complete content workflow (Draft → In Review → Published)
- ✅ Role-based permissions (create, update, submit, approve, delete, view)
- ✅ Input validation (title, body, sector, unknown fields, UUIDs)
- ✅ List operations (pagination, filtering, sorting)
- ✅ Soft delete functionality
- ✅ Cache invalidation

**Total E2E Tests**: 102 tests across 7 test suites

## Test Organization Principles

### 1. Separation of Concerns
- **Unit tests**: Test individual functions and business logic in isolation
- **E2E tests**: Test complete user workflows through HTTP endpoints

### 2. Independence
- Each E2E test file is independent and can run in isolation
- Tests don't share state between files
- Database is reset for each test file

### 3. Focused Testing
- Each test file focuses on a specific feature or concern
- Tests are grouped by functionality using `describe` blocks
- Clear, descriptive test names

### 4. Shared Setup
- Common E2E setup logic is in `test/helpers/test-setup.ts`
- Reusable functions for creating test apps and seeding users
- Consistent test user creation across all files

## Writing New Tests

### Unit Tests

1. Create a `.spec.ts` file next to the source file
2. Use Jest and NestJS testing utilities
3. Mock dependencies using `jest.fn()`
4. Test business logic, not implementation details

Example:
```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { MyService } from './my.service';

describe('MyService', () => {
  let service: MyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MyService],
    }).compile();

    service = module.get<MyService>(MyService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
```

### E2E Tests

1. Create a new file in `test/e2e/` with pattern `*.e2e-spec.ts`
2. Import test setup helpers
3. Use `supertest` for HTTP requests
4. Test complete user workflows

Example:
```typescript
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, closeTestApp, TestUsers } from '../helpers/test-setup';

describe('My Feature (e2e)', () => {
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

  it('should work', () => {
    return request(app.getHttpServer())
      .get('/my-endpoint')
      .set('x-user-id', users.adminId)
      .expect(200);
  });
});
```

## Best Practices

### General
1. **Test behavior, not implementation**: Focus on what the code does, not how it does it
2. **One assertion per test**: Each test should verify a single behavior
3. **Descriptive names**: Test names should clearly describe what they test
4. **Arrange-Act-Assert**: Structure tests with clear setup, execution, and verification
5. **Avoid test interdependence**: Tests should pass in any order

### Unit Tests
1. **Mock external dependencies**: Database, HTTP clients, external services
2. **Test edge cases**: Empty inputs, null values, boundary conditions
3. **Test error handling**: Verify exceptions are thrown correctly
4. **Keep tests fast**: Unit tests should run in milliseconds

### E2E Tests
1. **Test complete workflows**: Simulate real user interactions
2. **Use real database**: E2E tests use actual PostgreSQL and Redis
3. **Clean up after tests**: Always close the app in `afterAll`
4. **Test error responses**: Verify both success and failure cases
5. **Verify response structure**: Check status codes AND response bodies

## CI/CD Integration

Tests are designed to run in CI/CD pipelines:

```yaml
# Example GitHub Actions workflow
- name: Run Unit Tests
  run: npm test

- name: Run E2E Tests
  run: npm run test:e2e
```

Key features for CI:
- ✅ Docker services automatically managed
- ✅ Tests run sequentially to avoid conflicts
- ✅ Exit codes properly propagate
- ✅ 30-second timeout per test file
- ✅ Automatic cleanup on failure

## Debugging Tests

### View Detailed Output
```bash
npm run test:e2e -- --verbose
```

### Run Single Test
```bash
npm run test:e2e -- -t "should allow editor to create draft content"
```

### Keep Services Running
```bash
# Start services manually
docker compose -f docker-compose.test.yml up -d

# Run tests without teardown
DB_HOST=localhost DB_PORT=5433 npx jest --config ./test/jest-e2e.json

# Inspect database
docker exec -it qitae-test-db psql -U postgres -d qitae_test

# Clean up
docker compose -f docker-compose.test.yml down -v
```

## Test Maintenance

### When to Update Tests

1. **Feature changes**: Update tests when business logic changes
2. **API changes**: Update E2E tests when endpoints change
3. **Bug fixes**: Add regression tests for fixed bugs
4. **Refactoring**: Tests should still pass after refactoring

### Keeping Tests Fast

1. **Minimize database operations**: Use mocks in unit tests
2. **Parallel execution**: Unit tests run in parallel
3. **Sequential E2E tests**: E2E tests run sequentially to avoid conflicts
4. **Efficient setup**: Reuse test app instances where possible

## Performance Metrics

- **Unit tests**: ~2-3 seconds for full suite
- **E2E tests**: ~3-4 seconds for full suite
- **Total test time**: ~6-7 seconds

## Future Improvements

1. **Increase unit test coverage** to 90%+
2. **Add integration tests** for external services
3. **Add performance tests** for high-load scenarios
4. **Add contract tests** for API versioning
5. **Add mutation testing** to verify test quality

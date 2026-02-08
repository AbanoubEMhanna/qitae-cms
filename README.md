# Qitae CMS — Editorial Content Management Service

A backend service for managing editorial content with role-based workflows, built with **NestJS**, **TypeORM**, **PostgreSQL**, and **Redis**.

---

## Table of Contents

- [Project Structure](#project-structure)
- [How to Run](#how-to-run)
- [Docker Setup](#docker-setup)
- [Roles and Permissions](#roles-and-permissions)
- [Content Workflow](#content-workflow)
- [API Endpoints](#api-endpoints)
- [Swagger / API Docs](#swagger--api-docs)
- [Key Design Decisions](#key-design-decisions)
- [Async Behavior](#async-behavior)
- [Redis Caching](#redis-caching)
- [Optional Enhancements](#optional-enhancements)
- [Testing](#testing)
- [What I Would Improve With More Time](#what-i-would-improve-with-more-time)

---

## Project Structure

```
src/
├── main.ts                          # App bootstrap with global pipes & filters
├── app.module.ts                    # Root module — wires everything together
├── common/
│   ├── enums/
│   │   ├── role.enum.ts             # Admin, Editor, Reviewer
│   │   ├── content-status.enum.ts   # Draft, In_Review, Published
│   │   └── sector.enum.ts           # Technology, Finance, Healthcare, etc.
│   ├── decorators/
│   │   ├── roles.decorator.ts       # @Roles() decorator for route-level access
│   │   └── current-user.decorator.ts # @CurrentUser() param decorator
│   ├── guards/
│   │   ├── auth.guard.ts            # Mock auth — resolves user from x-user-id header
│   │   └── roles.guard.ts           # Enforces role-based access per route
│   └── filters/
│       └── http-exception.filter.ts # Global error handler — clean error responses
├── users/
│   ├── user.entity.ts               # User entity (id, name, email, role)
│   ├── users.service.ts             # User lookup service
│   └── users.module.ts
├── content/
│   ├── entities/
│   │   └── content.entity.ts        # Content entity with soft-delete support
│   ├── dto/
│   │   ├── create-content.dto.ts    # Validated create payload
│   │   ├── update-content.dto.ts    # Validated update payload (partial)
│   │   └── query-content.dto.ts     # Filtering + pagination query params
│   ├── content.service.ts           # Core business logic + workflow enforcement
│   ├── content.controller.ts        # REST endpoints
│   ├── content.module.ts
│   └── content.service.spec.ts      # Unit tests
├── audit-log/
│   ├── audit-log.entity.ts          # Audit log entry entity
│   ├── audit-log.service.ts         # Persists audit entries to DB
│   ├── audit-log.listener.ts        # Async event listeners (non-blocking)
│   └── audit-log.module.ts
├── cache/
│   └── redis-cache.module.ts        # Redis cache configuration (with fallback)
├── health.controller.ts             # GET /health endpoint for Docker healthchecks
└── database/
    └── seed.ts                      # Seeds sample users for testing

# Root files
Dockerfile                           # Multi-stage production build
docker-compose.yml                   # App + PostgreSQL + Redis
.dockerignore                        # Exclude node_modules, dist, etc.
```

---

## How to Run

### Option A: Docker (Recommended — One Command)

```bash
docker compose up -d
```

This starts all three services: **NestJS app** (port 3000), **PostgreSQL** (port 5432), and **Redis** (port 6379). The app waits for both database and cache to be healthy before starting.

Then seed sample users:

```bash
docker compose exec app node -e "
  // Or connect from host:
"
# From host machine (requires Node.js):
npx ts-node src/database/seed.ts
```

### Option B: Local Development

**Prerequisites:** Node.js >= 18, PostgreSQL >= 14, Redis >= 7 (optional)

```bash
# 1. Start infrastructure only
docker compose up postgres redis -d

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env

# 4. Seed sample users
npx ts-node src/database/seed.ts

# 5. Start dev server (hot reload)
npm run start:dev
```

### Seed Users

The seed script creates four users:

| Name          | Role     | Use the UUID from console output as `x-user-id` header |
|---------------|----------|---------------------------------------------------------|
| Admin User    | admin    | Full access                                             |
| Editor One    | editor   | Creates/edits own drafts                                |
| Editor Two    | editor   | Creates/edits own drafts                                |
| Reviewer User | reviewer | Reviews and approves content                            |

The server runs on `http://localhost:3000`. Health check: `GET /health`.

### Migration Strategy

In development, `synchronize: true` in TypeORM auto-creates/updates tables based on entities. In production, this should be replaced with TypeORM migrations:

```bash
# Generate a migration
npx typeorm migration:generate -d src/data-source.ts src/migrations/InitialSchema

# Run migrations
npx typeorm migration:run -d src/data-source.ts
```

---

## Docker Setup

### Architecture

```
┌────────────────────────────────────────────────┐
│                docker-compose                  │
│                                                │
│  ┌──────────┐  ┌───────────┐  ┌────────────┐  │
│  │  NestJS  │──│ PostgreSQL│  │   Redis    │  │
│  │  :3000   │  │  :5432    │  │   :6379    │  │
│  └──────────┘  └───────────┘  └────────────┘  │
│       │              │              │          │
│       └──────────────┴──────────────┘          │
│                qitae-network                   │
└────────────────────────────────────────────────┘
```

### Dockerfile (Multi-Stage Build)

The Dockerfile uses a two-stage build for minimal production image size:

1. **Builder stage** — Installs all dependencies and compiles TypeScript
2. **Production stage** — Copies only `dist/` and production dependencies, runs as non-root user

### Useful Commands

```bash
# Start everything
docker compose up -d

# View logs
docker compose logs -f app

# Rebuild after code changes
docker compose up -d --build

# Stop everything
docker compose down

# Stop and remove volumes (fresh start)
docker compose down -v
```

---

## Roles and Permissions

All permissions are enforced on the backend through two layers:

1. **`AuthGuard`** — Resolves the user from the `x-user-id` header. Returns `401` if missing or invalid.
2. **`RolesGuard`** — Checks the `@Roles()` decorator on each route. Returns `403` if the user's role is not allowed.

Additionally, the **`ContentService`** enforces fine-grained ownership and state-based rules:

| Action               | Admin | Editor              | Reviewer |
|----------------------|-------|---------------------|----------|
| Create draft         | ✅    | ✅                  | ❌        |
| Edit draft           | ✅    | ✅ (own drafts only) | ❌        |
| Edit after submission| ✅*   | ❌                  | ❌        |
| Submit for review    | ✅    | ✅ (own only)       | ❌        |
| Approve / publish    | ✅    | ❌                  | ✅        |
| View all content     | ✅    | ❌ (own only)       | ❌ (in_review only) |
| Soft delete          | ✅    | ❌                  | ❌        |

*Admins can only edit content that is still in draft status.

---

## Content Workflow

The content lifecycle follows a strict state machine:

```
  Draft  →  In_Review  →  Published
```

**Rules:**
- Skipping states is not allowed (e.g., Draft → Published returns 400)
- Invalid transitions return a clear error message explaining the current state and allowed transitions
- The approval endpoint is idempotent — calling it on already-published content returns the content without error

---

## API Endpoints

All endpoints require the `x-user-id` header for authentication.

### Create Draft

```
POST /content
Content-Type: application/json
x-user-id: <editor-or-admin-uuid>

{
  "title": "My Article",
  "body": "Article content here...",
  "sector": "technology"
}
```

### Update Draft

```
PATCH /content/:id
Content-Type: application/json
x-user-id: <editor-or-admin-uuid>

{
  "title": "Updated Title"
}
```

### Submit for Review

```
PATCH /content/:id/submit
x-user-id: <editor-or-admin-uuid>
```

### Approve / Publish

```
PATCH /content/:id/approve
x-user-id: <reviewer-or-admin-uuid>
```

### List Content (with pagination & filtering)

```
GET /content?status=draft&sector=technology&page=1&limit=10
x-user-id: <any-user-uuid>
```

### Get Single Content

```
GET /content/:id
x-user-id: <any-user-uuid>
```

### Soft Delete (Admin Only)

```
DELETE /content/:id
x-user-id: <admin-uuid>
```

---

## Swagger / API Docs

Interactive API documentation is available via **Swagger UI** when the app is running:

```
http://localhost:3000/api/docs
```

Features:
- Full OpenAPI 3.0 spec with all endpoints documented
- Request/response schemas with examples for every field
- Error response documentation (400, 401, 403, 404) per endpoint
- `x-user-id` authentication header — click **Authorize** and paste a user UUID
- Try-it-out functionality — test endpoints directly from the browser
- Enum dropdowns for `sector` and `status` fields
- Pagination parameters with defaults and limits

The raw JSON spec is also available at `http://localhost:3000/api/docs-json`.

---

## Key Design Decisions

1. **Mock Authentication via Header** — Using `x-user-id` keeps the assignment focused on business logic without the overhead of JWT setup. The `AuthGuard` is easily swappable for a real auth strategy.

2. **TypeORM with `synchronize: true`** — Ideal for development. In production, this would be replaced with explicit migrations for safety and reproducibility.

3. **Event-Driven Audit Logging** — Using NestJS `EventEmitter2` with `{ async: true }` ensures audit logging is non-blocking. This pattern scales well — in production, events could be sent to a message queue (RabbitMQ, Kafka).

4. **Guard-Based Authorization** — Two-layer approach: `AuthGuard` for identity, `RolesGuard` for route-level access, and service-level checks for ownership/state rules. This keeps controllers thin and business logic testable.

5. **Workflow as a State Machine** — The `VALID_TRANSITIONS` map makes the allowed state changes explicit and easy to extend. Invalid transitions return descriptive error messages.

6. **Soft Delete** — Using TypeORM's `@DeleteDateColumn` for reversible deletions. Soft-deleted content is automatically excluded from queries.

7. **Idempotent Approval** — Approving already-published content returns it as-is without error, making the endpoint safe for retries and race conditions.

8. **Global Exception Filter** — Ensures user errors never return 500. All known errors (validation, auth, permissions, bad requests) return appropriate HTTP status codes.

9. **Redis with Graceful Fallback** — The cache module attempts to connect to Redis; if unavailable, it silently falls back to in-memory caching. This means the app works locally without Redis and benefits from it in Docker/production.

10. **Multi-Stage Docker Build** — Separates build and runtime stages for minimal image size. Runs as non-root user for security. Includes health checks for orchestration readiness.

---

## Redis Caching

Published content is cached in Redis to reduce database load for frequently accessed articles.

**How it works:**

- When content is approved (→ Published), it is cached with a 5-minute TTL
- `GET /content/:id` checks Redis first before hitting the database
- Cache is invalidated on soft delete
- If Redis is unavailable, the app falls back to in-memory cache seamlessly

**Configuration:**

| Env Variable | Default     | Description      |
|-------------|-------------|------------------|
| `REDIS_HOST` | `localhost` | Redis host       |
| `REDIS_PORT` | `6379`      | Redis port       |

---

## Async Behavior

The **Audit Log Listener** (`audit-log.listener.ts`) handles content events asynchronously:

- `content.created` — Logs content creation
- `content.updated` — Logs field changes
- `content.status_changed` — Logs workflow transitions + simulates a notification
- `content.deleted` — Logs soft deletions

All handlers use `@OnEvent('...', { async: true })`, which means they run in the background without blocking the HTTP response. The logs are visible both in the console output and persisted in the `audit_logs` database table.

---

## Optional Enhancements

All four optional enhancements have been implemented:

| Enhancement            | Implementation                                                        |
|------------------------|-----------------------------------------------------------------------|
| **Pagination**         | `QueryContentDto` supports `page` and `limit` params with metadata    |
| **Audit Log**          | Full event-driven audit trail persisted in `audit_logs` table         |
| **Soft Delete**        | `@DeleteDateColumn` on Content entity, `DELETE /content/:id` endpoint |
| **Idempotent Approval**| Approving already-published content returns 200 without side effects  |

---

## Testing

Run the test suite:

```bash
npm test
```

The tests cover:

- **Permission checks** — Editor can't edit others' content, reviewer can't edit, admin has full access
- **Workflow enforcement** — Valid transitions succeed, invalid ones throw `BadRequestException`
- **Idempotent approval** — Re-approving published content doesn't emit events
- **Visibility rules** — Editors see only their content, reviewers see only in-review
- **Edge cases** — Non-existent content returns 404

---

## What I Would Improve With More Time

1. **Real Authentication** — Replace mock `x-user-id` header with JWT-based auth using `@nestjs/passport` and `@nestjs/jwt`.

2. **Database Migrations** — Replace `synchronize: true` with TypeORM migration files for safe schema evolution.

3. **E2E Tests** — Add integration tests using `supertest` with a real test database to validate the full HTTP request lifecycle.

4. **Rate Limiting** — Add `@nestjs/throttler` to protect endpoints from abuse.

5. **API Documentation** — Integrate Swagger via `@nestjs/swagger` with auto-generated OpenAPI docs.

6. **Content Versioning** — Track content revisions so editors can see change history.

7. **CI/CD Pipeline** — Add GitHub Actions workflow for automated testing, linting, and Docker image builds.

8. **Logging** — Structured JSON logging with correlation IDs for request tracing in production.

9. **Input Sanitization** — Sanitize HTML in the body field to prevent XSS if content is rendered on the frontend.

10. **Redis Sentinel/Cluster** — For production high-availability, switch from standalone Redis to Sentinel or Cluster mode.

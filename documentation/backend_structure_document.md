# Backend Structure Document

## 1. Backend Architecture

Our backend is built as a modular, TypeScript-based Express.js application. Key design patterns and frameworks:

- **Modular structure**: Separate folders for routes, controllers, services, middleware, and database configuration.
- **Express.js**: Lightweight web framework handling HTTP requests and routing.
- **Drizzle ORM**: Provides type-safe database models and queries on top of PostgreSQL.
- **Dependency Injection** (via simple factory functions): Controllers depend on service modules for business logic, improving testability and maintainability.

How this supports our goals:
- **Scalability**: Stateless Express servers can be run behind a load balancer and scaled horizontally. Redis and CDN reduce load on primary data store.
- **Maintainability**: Clear separation of concerns (routing vs. business logic vs. data access) makes it easy to update or replace components.
- **Performance**: Redis caching for frequently accessed reads; Drizzle ORM generates optimized SQL queries. Asynchronous controllers ensure non-blocking I/O.

## 2. Database Management

We use **Supabase PostgreSQL** as our main data store, accessed through Drizzle ORM, supplemented by **Redis** for caching:

- PostgreSQL (SQL):
  - Hosted and managed by Supabase.
  - ACID-compliant, relational data model.
  - Backup, replication, and point-in-time recovery managed by Supabase.
- Drizzle ORM:
  - Defines schema in TypeScript and auto-generates migrations.
  - Enforces type safety between code and database.
- Redis (NoSQL key-value):
  - Managed Redis instance (e.g., Redis Labs or AWS ElastiCache).
  - Caches public invitation details, session data, and other read-heavy queries.

Data management practices:
- **Migrations**: Versioned schema changes via Drizzle migration scripts.
- **Indexing**: Foreign keys and frequently filtered columns (e.g., invitation code) are indexed.
- **Connection pooling**: Drizzle uses a pooled client to manage database connections efficiently.

## 3. Database Schema

Below is a high-level, human-readable overview, followed by SQL definitions for the PostgreSQL schema.

### Schema Overview (Tables and Relationships)
- **users**: Registered accounts with authentication metadata.
- **invitations**: Digital invitations created by users.
- **events**: Events tied to invitations (date, time, location).
- **guests**: Recipients of invitations, linked to a specific invitation.
- **payments**: Records of invoices and payment statuses via Xendit.

### PostgreSQL Schema (SQL)
```
-- Users table (Supabase links directly to auth.users, but we mirror key profile fields)
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  full_name       TEXT,
  theme_preference TEXT DEFAULT 'system',
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Invitations table
CREATE TABLE IF NOT EXISTS invitations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT,
  access_code   TEXT UNIQUE,
  is_public     BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Events table (one per invitation)
CREATE TABLE IF NOT EXISTS events (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  UUID NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  start_time     TIMESTAMP WITH TIME ZONE NOT NULL,
  end_time       TIMESTAMP WITH TIME ZONE,
  location       TEXT,
  address        TEXT
);

-- Guests table (invitee details)
CREATE TABLE IF NOT EXISTS guests (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  UUID NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  email          TEXT,
  rsvp_status    TEXT CHECK (rsvp_status IN ('pending','accepted','declined')) DEFAULT 'pending',
  created_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payments table (Xendit invoices)
CREATE TABLE IF NOT EXISTS payments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
  invitation_id    UUID REFERENCES invitations(id) ON DELETE SET NULL,
  xendit_invoice_id TEXT NOT NULL,
  amount           NUMERIC(10,2) NOT NULL,
  currency         TEXT DEFAULT 'IDR',
  status           TEXT CHECK (status IN ('pending','paid','expired','failed')) DEFAULT 'pending',
  created_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## 4. API Design and Endpoints

We follow a RESTful approach. Every endpoint lives under `/api` and uses JSON for requests and responses. Key route groups:

- **Authentication** (`/api/auth`)
  - POST `/signup`: Create a new user via Supabase Auth.
  - POST `/signin`: Exchange credentials for a JWT.
  - POST `/signout`: Revoke or clear client session.

- **Invitations** (`/api/invitations`)
  - GET `/` : List current user’s invitations.
  - POST `/` : Create a new invitation.
  - GET `/:id` : Fetch invitation details (public or private).
  - PATCH `/:id` : Update invitation metadata.
  - DELETE `/:id` : Remove invitation.

- **Events** (`/api/events`)
  - POST `/` : Add event date/time to an invitation.
  - PATCH `/:id` : Update event details.
  - DELETE `/:id` : Remove an event.

- **Guests** (`/api/guests`)
  - POST `/` : Add a guest to an invitation.
  - PATCH `/:id` : Update RSVP status.
  - DELETE `/:id` : Remove a guest.

- **Payments** (`/api/payments`)
  - POST `/invoice` : Create an invoice in Xendit.
  - GET `/:invoiceId` : Check invoice status.
  - POST `/webhooks/xendit` : Receive payment updates from Xendit.

Each route uses:  
- **Middleware** for JWT validation (Supabase Admin SDK).  
- **Input validation** (Zod schemas) to sanitize and type-check payloads.  
- **Error-handling middleware** for consistent 4xx/5xx responses.

## 5. Hosting Solutions

Our infrastructure leverages managed and reliable cloud services:

- **Express API**: Hosted on AWS Elastic Container Service (ECS) with Fargate tasks, or alternatives like Heroku or Digital Ocean App Platform.
- **PostgreSQL**: Managed by Supabase, with built-in backups, scaling, and security.
- **Redis**: Managed Redis instance (e.g., Redis Labs or AWS ElastiCache).

Benefits:
- **Reliability**: Fargate and Supabase both offer multi-AZ deployments and automated failover.
- **Scalability**: Auto-scaling groups for ECS tasks; Supabase scales the database vertically or horizontally.
- **Cost-effectiveness**: Pay-as-you-go on cloud resources; removes overhead of self-managing servers.

## 6. Infrastructure Components

- **Load Balancer**: AWS Application Load Balancer distributes traffic across Express containers.
- **Redis Cache**: Sits between API and database for read-heavy endpoints; reduces latency and DB load.
- **CDN**: Cloudflare or AWS CloudFront for serving static assets and public invitation pages.
- **CI/CD Pipeline**: GitHub Actions or GitLab CI builds Docker images, runs tests, and deploys to ECS.
- **Environment Variables**: Centralized via AWS Parameter Store or Secrets Manager; includes Supabase URL, keys, Xendit API keys, Redis URL.

These components work in concert to ensure high availability, low latency, and rapid deployment.

## 7. Security Measures

- **Authentication & Authorization**:
  - Supabase Auth issues JWTs. Express middleware verifies tokens on each protected route.
  - Role-based checks when needed (e.g., only invitation owner can edit/delete).
- **Data Encryption**:
  - HTTPS/TLS enforced at load balancer.
  - PostgreSQL data encrypted at rest by Supabase.
- **Input Validation**:
  - Zod schemas validate and sanitize all incoming JSON.
- **HTTP Security Headers**:
  - Helmet middleware sets security headers (CSP, HSTS, XSS protection).
- **Webhooks**:
  - Xendit webhook requests are verified via signature headers to prevent spoofing.
- **Secrets Management**:
  - Environment variables stored securely; no secrets in code.

## 8. Monitoring and Maintenance

- **Logging**:
  - Structured logs (JSON) sent to CloudWatch or Datadog.
  - Track request latency, error rates, and custom business metrics (invoices created).
- **Metrics & Alerts**:
  - Prometheus + Grafana or Datadog for real-time dashboards.
  - Alerts on high error rates, CPU/memory thresholds, Redis cache misses, or DB connection issues.
- **Backups & Migrations**:
  - Supabase automated daily backups; manual restores available.
  - Drizzle migrations run at deploy time; rollback scripts tested in staging.
- **Dependency Updates**:
  - Dependabot or Renovate automates patch PRs.
  - Regular review of major version upgrades in development window.

## 9. Conclusion and Overall Backend Summary

This backend combines a modular Express.js application with a type-safe Drizzle ORM layer on Supabase PostgreSQL, enhanced by Redis caching and Xendit payment integration. Our architecture is:

- **Scalable**: Stateless services and managed infrastructure let us grow seamlessly.
- **Maintainable**: Clear project structure, type safety, and CI/CD ensure rapid feature development and safe deployments.
- **Performant**: Redis cache, CDN distribution, and optimized queries keep user-facing operations snappy.
- **Secure**: End-to-end encryption, JWT-based auth, input validation, and secure secret storage protect user data.

Unique aspects:
- **Drizzle ORM** for a completely type-driven database layer.
- **Supabase Auth** integration for seamless user management.
- **Xendit** payment gateway embedded via well-defined service modules.
- **Redis caching** strategy for public invitation pages, balancing cost and speed.

Together, these components deliver a robust, user-centric digital invitation SaaS backend that aligns perfectly with the project’s goals and ensures a smooth developer and user experience.
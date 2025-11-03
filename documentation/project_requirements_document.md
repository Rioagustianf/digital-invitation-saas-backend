# Project Requirements Document (PRD)

## 1. Project Overview

This project is a backend service for a **Digital Invitation SaaS**. It exposes a set of RESTful APIs for user authentication, invitation and event management, guest lists, payment processing, and public invitation viewing. The backend is built with **Express.js**, uses **Supabase Auth** for user management, **Supabase PostgreSQL** via **Drizzle ORM** for data storage, **Redis** for caching, and the **Xendit** payment gateway for handling invoices and subscriptions.

The service will power a separate frontend client (React, Next.js, or mobile) to deliver a polished invitation-making experience. Key objectives include: secure and reliable user authentication, scalable invitation CRUD operations, real-time payment handling with Xendit, and sub-200ms response times for public invitation lookups via Redis caching. Success is measured by uptime (99.9%), average API response times (<200ms), and error rates (<1%).

---

## 2. In-Scope vs. Out-of-Scope

### In-Scope (Version 1)
- User sign-up, sign-in, password resets via Supabase Auth.  
- Protected API endpoints with JWT validation middleware.  
- CRUD operations for **Events**, **Invitations**, and **Guests**.  
- Payment integration: create invoices, handle Xendit webhooks, record payment status.  
- Public invitation retrieval endpoints, cached in Redis.  
- Drizzle ORM schema definitions and migrations for core tables.  
- Centralized error handling and input validation (e.g., Zod).  
- Basic API documentation (OpenAPI/Swagger).  

### Out-of-Scope (Phase 1)
- Frontend/UI implementation (to be handled separately).  
- Email or SMS distribution of invitations.  
- Advanced analytics or usage metrics dashboard.  
- Multi-tenant billing plans beyond per-invoice payments.  
- Localization or multi-language support.  
- A/B testing, feature flags, or experimentation frameworks.

---

## 3. User Flow

A new user visits the frontend and clicks “Sign Up.” The frontend calls `POST /api/auth/signup` with email and password. Supabase Auth handles account creation and returns a JWT. The frontend stores the JWT and calls `GET /api/events` to load an empty dashboard. The user clicks “Create Event,” triggering `POST /api/events` and then is directed to add invitations and guests via `POST /api/invitations` and `POST /api/guests`.

When ready to collect payment (e.g., for a premium template), the frontend calls `POST /api/payments/invoice`. The backend uses the Xendit SDK to generate an invoice and returns a payment link. Xendit sends a webhook to `POST /api/webhooks/xendit` once the invoice is paid. The backend updates the `payments` record and unlocks premium features for the user. Meanwhile, any guest opening a public invitation hits `GET /api/invitations/:id/public`. The backend first checks Redis cache; on a miss, it fetches from PostgreSQL, caches the result, and returns the invitation details to the client.

---

## 4. Core Features

- **Authentication & Authorization** 
  • Sign-up, sign-in, password reset (Supabase Auth)  
  • JWT validation middleware for protected routes  

- **Event Management** 
  • Create, read, update, delete events  
  • Link events to invitations and guests  

- **Invitation Management** 
  • CRUD invitations (design template, event date/time, venue)  
  • Public endpoint to view invitation details  

- **Guest Management** 
  • Add, update, remove guests per invitation  
  • RSVP status tracking  

- **Payment Processing** 
  • Invoice creation (`/api/payments/invoice`) via Xendit Node SDK  
  • Webhook handler (`/api/webhooks/xendit`) for payment status updates  
  • Persist payment status in `payments` table  

- **Caching Layer** 
  • Redis integration for public invitation lookups  
  • TTL-based cache invalidation  

- **Data Layer** 
  • Drizzle ORM schemas for users, events, invitations, guests, payments  
  • Migration scripts and seed data setup  

- **Validation & Documentation** 
  • Input validation (Zod or Joi) for all endpoints  
  • Centralized error handler  
  • OpenAPI/Swagger spec for API contracts  

---

## 5. Tech Stack & Tools

- **Runtime & Framework**: Node.js (v18+), Express.js  
- **Language**: TypeScript  
- **Authentication**: Supabase Auth (JWT-based)  
- **Database**: Supabase PostgreSQL  
- **ORM**: Drizzle ORM  
- **Cache**: Redis (ioredis client)  
- **Payment Gateway**: Xendit Node.js SDK  
- **Validation**: Zod (or Joi)  
- **API Documentation**: OpenAPI (Swagger)  
- **Testing**: Jest, Supertest  
- **Dev Tools**: Docker (for local Redis), ESLint, Prettier  

---

## 6. Non-Functional Requirements

- **Performance**:  
  • Public invitation endpoint latency < 200ms (95th percentile)  
  • Backend response times for protected routes < 300ms  

- **Scalability**:  
  • Stateless Express instances behind a load balancer  
  • Redis for horizontal scaling of read-heavy traffic  

- **Security**:  
  • HTTPS-only traffic  
  • JWT verification on all protected routes  
  • Input sanitization and validation to prevent injection  
  • Secrets stored in environment variables (no hard-coded keys)  

- **Reliability & Availability**:  
  • Uptime target: 99.9%  
  • Automatic retries for transient database or Xendit errors  

- **Maintainability**:  
  • Modular folder structure (routes, controllers, services, middleware, db)  
  • End-to-end TypeScript type safety  

- **Compliance**:  
  • Data protection in line with GDPR for user personal data  

---

## 7. Constraints & Assumptions

- Supabase Auth and PostgreSQL are fully managed services (no self-hosted DB).  
- Xendit API availability and regional restrictions apply.  
- Redis is deployed in a highly available mode (master/replica) or managed cloud offering.  
- The frontend will handle session-refresh and token storage (backend only verifies JWT).  
- Invitations and events data volumes are moderate (< 1M records) in V1.  

---

## 8. Known Issues & Potential Pitfalls

- **Xendit Webhook Reliability**: Webhooks may be delayed or retried. Implement idempotency (store webhook IDs) to avoid duplicate processing.  
- **Cache Invalidation**: If an invitation is updated, ensure the Redis cache is invalidated or refreshed.  
- **JWT Expiry**: Tokens may expire during user sessions. Plan for token refresh flows on the frontend.  
- **Rate Limits**: Supabase has API rate limits. Design retry logic and exponential back-off for Auth operations.  
- **Database Migration Drift**: Keep migration scripts in version control and run them atomically to avoid schema mismatches.  


---

This PRD outlines all the requirements and clear boundaries for building the **Digital Invitation SaaS Backend**. With this as the single source of truth, subsequent technical docs (Tech Stack, File Structure, API Specs, Frontend Guidelines) can be drafted without ambiguity.
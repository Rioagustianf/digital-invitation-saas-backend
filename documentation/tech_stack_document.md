# Digital Invitation SaaS – Tech Stack Document

This document explains, in plain language, the technology choices behind the Digital Invitation SaaS project. It describes how each piece of the stack works and why we picked it, so anyone can understand how the application is built and maintained.

## Frontend Technologies
We separate the user interface from the backend, building a dedicated frontend that talks to our Express API.

- React (with Next.js)
  - Provides a component-based approach for building interactive web pages.
  - Next.js adds server-side rendering and easy page routing, improving load times and SEO.
- Shadcn UI
  - A set of pre-built, accessible React components (buttons, forms, modals).
  - Ensures a consistent look and feel across the app without building everything from scratch.
- Tailwind CSS
  - A utility-first styling framework that lets us apply design rules (colors, spacing, typography) right in our markup.
  - Speeds up design work and keeps styles consistent.
- Theme Management
  - Supports light, dark, and system themes stored per user.
  - Allows users to pick their preferred look and have it remembered across sessions.

## Backend Technologies
The backend powers authentication, data storage, business logic, and external integrations.

- Node.js with Express.js
  - A lightweight server framework that handles HTTP requests and routes them to the right logic.
  - Express middleware makes it easy to plug in authentication, validation, and error handling.
- TypeScript
  - Adds static typing to JavaScript, catching many errors at build time instead of at runtime.
  - Works end-to-end—from data schema definitions to API responses—ensuring consistency.
- Supabase Auth (built on PostgreSQL)
  - Manages user sign-up, sign-in, password resets, and JWT token issuance.
  - Provides secure, out-of-the-box authentication flows without building them from scratch.
- Supabase PostgreSQL
  - A fully managed, scalable relational database to store users, invitations, events, guests, and payments.
  - Offers built-in backups, monitoring, and easy connection strings for our code.
- Drizzle ORM
  - A TypeScript-friendly library for defining database schemas and running queries in a type-safe way.
  - Ensures our database models and code remain in sync, reducing mistakes.
- Redis (via ioredis)
  - An in-memory data store used as a cache to speed up frequent lookups (e.g., public invitation details).
  - Reduces load on the primary database and improves response times.
- Project Structure
  - `routes/`: Defines URL paths (e.g., `/api/invitations`, `/api/payments`).
  - `controllers/`: Contains the code that processes requests and prepares responses.
  - `services/`: Encapsulates business logic (e.g., talking to Xendit, caching with Redis).
  - `middleware/`: Handles authentication checks, input validation, and error formatting.
  - `db/`: Holds Drizzle ORM setup and schema definitions.
  - `config/`: Central place for environment-based settings (database URLs, API keys).

## Infrastructure and Deployment
We chose reliable hosting, version control, and automated deployment to keep the application safe and up-to-date.

- Git & GitHub
  - Version control system to track code changes, collaborate, and roll back if needed.
- GitHub Actions (CI/CD)
  - Automatically runs tests, linting, and builds on every pull request or merge.
  - Deploys successful changes to our staging or production environments.
- Docker (optional for backend)
  - Containerizes the Express app for consistent environments across development, testing, and production.
  - Ensures "it works on my machine" disappears.
- Hosting Platforms
  - Frontend: Vercel (designed for Next.js) for automatic builds and global edge caching.
  - Backend: Cloud provider (AWS ECS, Heroku, or DigitalOcean App Platform) running Docker containers or native Node.js.
  - Supabase provides the managed database and authentication service, reducing operational overhead.

## Third-Party Integrations
These services extend our core functionality without reinventing the wheel.

- Xendit Payment Gateway
  - Processes payments, generates invoices, and sends webhooks on payment updates.
  - We created a dedicated payment service module and Express endpoints (e.g., `/api/payments/invoice`, `/api/webhooks/xendit`).
- Supabase (Auth & Database)
  - Combines user management and a managed PostgreSQL database in one platform.
  - Offers SDKs for both client (frontend) and server (backend) use.
- Redis
  - Provides ultra-fast caching for frequent reads (e.g., public invitation pages) to lower database costs.

## Security and Performance Considerations
We implemented multiple layers of security and speed optimizations to protect user data and deliver a smooth experience.

- Authentication & Authorization
  - Supabase Auth issues JWTs that Express middleware verifies on each request.
  - Protected routes ensure only logged-in users can perform actions like creating invitations.
- Input Validation
  - We use a schema validation library (e.g., Zod) to check all incoming data, blocking malicious or malformed inputs.
- Centralized Error Handling
  - Express middleware captures errors, logs them, and returns a consistent response format to the client.
- HTTPS Everywhere
  - All connections (frontend ↔ backend ↔ Supabase) occur over HTTPS to encrypt data in transit.
- Caching Strategy with Redis
  - Before hitting the database, the app checks Redis for cached data.
  - Cache entries have a configurable Time-To-Live (TTL) to balance freshness and performance.
- Type Safety
  - TypeScript and Drizzle ORM guarantee that our database models, API inputs, and outputs match, preventing runtime mismatches.

## Conclusion and Overall Tech Stack Summary
We chose this stack to meet our goals of security, performance, and developer productivity:

- **Frontend**: Next.js + React + Shadcn UI + Tailwind ensures a fast, responsive user interface with consistent styling.
- **Backend**: Express.js + TypeScript powers a modular, maintainable API layer.
- **Authentication & Data**: Supabase Auth + PostgreSQL delivers secure user management and reliable data storage.
- **Data Layer**: Drizzle ORM brings type safety from database to code.
- **Caching**: Redis boosts performance for high-traffic endpoints.
- **Payments**: Xendit handles invoicing and payment status updates without building a payment engine ourselves.
- **Deployment**: GitHub Actions, Docker, and managed cloud services streamline releases and keep environments consistent.

This combination offers a scalable, secure, and easy-to-maintain foundation for a digital invitation SaaS application, letting us focus on building features rather than reinventing infrastructure.

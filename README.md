# Digital Invitation SaaS Backend

A comprehensive backend SaaS for digital invitations built with Express.js, featuring authentication, payment processing, analytics, and multi-tenant architecture.

## Tech Stack

- **Runtime:** Node.js with TypeScript
- **Framework:** [Express.js](https://expressjs.com/)
- **Authentication:** [Supabase Auth](https://supabase.com/auth) with JWT validation
- **Database:** [PostgreSQL](https://www.postgresql.org/) with [Supabase](https://supabase.com/)
- **ORM:** [Drizzle ORM](https://orm.drizzle.team/)
- **Cache:** [Redis](https://redis.io/)
- **Payment Gateway:** [Xendit](https://www.xendit.co/)
- **Validation:** [Zod](https://zod.dev/) & [Express Validator](https://express-validator.github.io/)
- **Logging:** [Winston](https://github.com/winstonjs/winston)
- **Security:** Helmet, CORS, Rate Limiting

## Features

- 🔐 **Secure Authentication** - Supabase Auth with JWT validation
- 💳 **Payment Processing** - Xendit integration with multiple payment methods
- 📊 **Analytics & Reporting** - Comprehensive event analytics
- 🎫 **Multi-tenant Architecture** - Isolated user data and events
- 📱 **QR Code Generation** - Digital invitation QR codes
- 📧 **Guest Management** - RSVP tracking and guest lists
- 🎨 **Template System** - Customizable invitation templates
- 📈 **Subscription Management** - Tiered pricing plans
- 🔄 **Real-time Updates** - Redis caching for fast responses
- 📝 **Comprehensive Logging** - Winston with structured logs

## Prerequisites

Before you begin, ensure you have the following:
- Node.js 18+ installed
- PostgreSQL database (Supabase recommended)
- Redis server
- Xendit account for payment processing
- Supabase project for authentication and database

## Getting Started

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd digital-invitation-saas-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Variables Setup**
   - Copy the `.env.example` file to `.env`:
     ```bash
     cp .env.example .env
     ```
   - Configure your environment variables:
     ```bash
     # Database Configuration (Supabase)
     DATABASE_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
     SUPABASE_URL=https://[PROJECT-REF].supabase.co
     SUPABASE_ANON_KEY=[SUPABASE_ANON_KEY]
     SUPABASE_SERVICE_ROLE_KEY=[SUPABASE_SERVICE_ROLE_KEY]
     SUPABASE_JWT_SECRET=[SUPABASE_JWT_SECRET]

     # Redis Configuration
     REDIS_URL=redis://localhost:6379

     # Xendit Payment Gateway
     XENDIT_SECRET_KEY=[XENDIT_SECRET_KEY]
     XENDIT_PUBLIC_KEY=[XENDIT_PUBLIC_KEY]
     XENDIT_WEBHOOK_TOKEN=[XENDIT_WEBHOOK_TOKEN]

     # Server Configuration
     PORT=3001
     NODE_ENV=development
     CORS_ORIGIN=http://localhost:3000
     JWT_SECRET=[YOUR_JWT_SECRET]
     ```

4. **Database Setup**
   ```bash
   # Generate database migrations
   npm run db:generate

   # Push schema to database
   npm run db:push

   # Seed database with initial data
   npm run db:seed
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```

   The server will start on `http://localhost:3001`

## API Documentation

### Authentication Endpoints

- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/me` - Update user profile

### Event Management

- `GET /api/events` - Get user events (paginated)
- `POST /api/events` - Create new event
- `GET /api/events/:id` - Get event details
- `PUT /api/events/:id` - Update event
- `DELETE /api/events/:id` - Delete event
- `POST /api/events/:id/publish` - Publish/unpublish event
- `GET /api/events/:id/statistics` - Get event statistics
- `POST /api/events/:id/duplicate` - Duplicate event

### Invitation Management

- `GET /api/invitations` - Get invitations for event
- `POST /api/invitations` - Create invitation
- `GET /api/invitations/:id` - Get invitation details
- `PUT /api/invitations/:id` - Update invitation
- `DELETE /api/invitations/:id` - Delete invitation
- `POST /api/invitations/:id/send` - Mark as sent
- `POST /api/invitations/bulk` - Bulk create invitations
- `GET /api/invitations/:id/qr` - Generate QR code

### Guest Management

- `GET /api/guests` - Get guests for invitation
- `POST /api/guests` - Create guest
- `GET /api/guests/:id` - Get guest details
- `PUT /api/guests/:id` - Update guest
- `DELETE /api/guests/:id` - Delete guest
- `POST /api/guests/:id/checkin` - Check in guest
- `POST /api/guests/bulk-rsvp` - Bulk RSVP update

### Public Access

- `GET /api/public/invitations/:publicUrl` - Get public invitation
- `POST /api/guests/public/:publicUrl/rsvp/:guestId` - Public RSVP

### Payment & Subscriptions

- `GET /api/payments/packages` - Get payment packages
- `GET /api/payments` - Get user payments
- `POST /api/payments` - Create payment
- `GET /api/payments/subscription` - Get user subscription
- `POST /api/payments/subscription/cancel` - Cancel subscription

### Analytics

- `GET /api/analytics/event/:eventId` - Get event analytics
- `GET /api/analytics/event/:eventId/overview` - Get event overview
- `GET /api/analytics/user/overview` - Get user analytics
- `GET /api/analytics/export/event/:eventId` - Export analytics

### Webhooks

- `POST /api/webhooks/xendit` - Xendit payment webhook

## Database Schema

The application uses the following main tables:

- `users` - User accounts (managed by Supabase Auth)
- `events` - Event/invitation data
- `invitations` - Individual invitation instances
- `guests` - Guest responses and details
- `payments` - Payment records
- `subscriptions` - User subscription data
- `payment_packages` - Available payment plans
- `event_templates` - Invitation templates
- `analytics` - Event analytics data

## Development Scripts

```bash
# Development
npm run dev          # Start development server with hot reload
npm run build        # Build for production
npm run start        # Start production server

# Database
npm run db:generate  # Generate Drizzle migrations
npm run db:push      # Push schema to database
npm run db:migrate   # Run database migrations
npm run db:studio    # Open Drizzle Studio
npm run db:seed      # Seed database with initial data
npm run db:reset     # Reset database (dangerous!)

# Quality
npm run lint         # Run ESLint
npm run lint:fix     # Fix linting issues
npm run test         # Run tests
npm run test:watch   # Run tests in watch mode

# Docker
npm run docker:build # Build Docker image
npm run docker:up    # Start with Docker Compose
npm run docker:down  # Stop Docker Compose
```

## Project Structure

```
src/
├── config/          # Configuration files (Redis, Supabase, Xendit)
├── middleware/      # Express middleware (auth, error handling)
├── routes/          # API route handlers
├── services/        # Business logic services
├── utils/           # Utility functions (logger, validation)
├── scripts/         # Database seeding and utilities
└── types/           # TypeScript type definitions

db/
├── schema/          # Drizzle database schemas
└── index.ts         # Database connection

logs/               # Application logs (auto-created)
```

## Security Features

- JWT-based authentication with Supabase
- Request rate limiting
- CORS configuration
- Input validation and sanitization
- SQL injection prevention with Drizzle ORM
- Webhook signature verification
- Secure headers with Helmet

## Monitoring & Logging

- Structured logging with Winston
- Request logging with Morgan
- Error tracking and reporting
- Performance monitoring
- Database query logging (development)

## Deployment

The application is containerized and ready for deployment:

```bash
# Build Docker image
docker build -t digital-invitation-saas-backend .

# Run with Docker Compose
docker-compose up -d
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

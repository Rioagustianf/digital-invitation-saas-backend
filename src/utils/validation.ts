import { z } from 'zod';

// Event validation schemas
export const createEventSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title too long'),
  description: z.string().max(2000, 'Description too long').optional(),
  eventType: z.enum(['wedding', 'birthday', 'corporate', 'party', 'meeting', 'other']),
  eventDate: z.string().datetime('Invalid date format'),
  eventTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)').optional(),
  timezone: z.string().min(1, 'Timezone is required'),
  venue: z.string().max(500, 'Venue name too long').optional(),
  venueAddress: z.string().max(1000, 'Address too long').optional(),
  venueLat: z.number().min(-90).max(90).optional(),
  venueLng: z.number().min(-180).max(180).optional(),
  coverImageUrl: z.string().url('Invalid image URL').optional(),
  theme: z.string().max(100, 'Theme name too long').optional(),
  maxGuests: z.number().int().positive().optional(),
  rsvpDeadline: z.string().datetime('Invalid date format').optional(),
});

export const updateEventSchema = createEventSchema.partial();

// Invitation validation schemas
export const createInvitationSchema = z.object({
  eventId: z.string().uuid('Invalid event ID'),
  recipientName: z.string().min(1, 'Recipient name is required').max(200, 'Name too long'),
  recipientEmail: z.string().email('Invalid email address').optional(),
  recipientPhone: z.string().regex(/^[+]?[\d\s\-()]+$/, 'Invalid phone number').optional(),
  personalMessage: z.string().max(1000, 'Message too long').optional(),
});

export const updateInvitationSchema = createInvitationSchema.partial();

// Guest validation schemas
export const createGuestSchema = z.object({
  invitationId: z.string().uuid('Invalid invitation ID'),
  name: z.string().min(1, 'Guest name is required').max(200, 'Name too long'),
  email: z.string().email('Invalid email address').optional(),
  phone: z.string().regex(/^[+]?[\d\s\-()]+$/, 'Invalid phone number').optional(),
  isPrimaryGuest: z.boolean().default(false),
  dietaryRestrictions: z.string().max(500, 'Dietary restrictions too long').optional(),
  specialRequests: z.string().max(1000, 'Special requests too long').optional(),
  plusOne: z.boolean().default(false),
  plusOneName: z.string().max(200, 'Plus one name too long').optional(),
});

export const updateGuestSchema = z.object({
  rsvpStatus: z.enum(['pending', 'attending', 'not_attending', 'maybe']),
  dietaryRestrictions: z.string().max(500, 'Dietary restrictions too long').optional(),
  specialRequests: z.string().max(1000, 'Special requests too long').optional(),
  plusOne: z.boolean().optional(),
  plusOneName: z.string().max(200, 'Plus one name too long').optional(),
  plusOneRsvpStatus: z.enum(['pending', 'attending', 'not_attending', 'maybe']).optional(),
});

// RSVP validation schemas
export const rsvpSchema = z.object({
  status: z.enum(['attending', 'not_attending', 'maybe'], 'Invalid RSVP status'),
  dietaryRestrictions: z.string().max(500, 'Dietary restrictions too long').optional(),
  specialRequests: z.string().max(1000, 'Special requests too long').optional(),
  plusOne: z.boolean().optional(),
  plusOneName: z.string().max(200, 'Plus one name too long').optional(),
  plusOneRsvpStatus: z.enum(['attending', 'not_attending', 'maybe']).optional(),
});

// Payment validation schemas
export const createPaymentSchema = z.object({
  packageId: z.string().uuid('Invalid package ID'),
  amount: z.number().positive('Amount must be positive'),
  currency: z.string().length(3, 'Invalid currency code').default('IDR'),
  paymentMethod: z.enum(['virtual_account', 'ewallet', 'credit_card', 'bank_transfer']).optional(),
  successRedirectUrl: z.string().url('Invalid success URL').optional(),
  failureRedirectUrl: z.string().url('Invalid failure URL').optional(),
});

export const paymentPackageSchema = z.object({
  name: z.string().min(1, 'Package name is required').max(100, 'Name too long'),
  description: z.string().max(1000, 'Description too long').optional(),
  price: z.number().positive('Price must be positive'),
  currency: z.string().length(3, 'Invalid currency code').default('IDR'),
  maxEvents: z.number().int().nonnegative().optional(),
  maxInvitationsPerEvent: z.number().int().positive().optional(),
  features: z.array(z.string(), 'Features must be an array of strings'),
  isActive: z.boolean().default(true),
});

// User validation schemas
export const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name too long').optional(),
});

// Pagination and filtering schemas
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const eventFilterSchema = z.object({
  status: z.enum(['draft', 'published', 'archived']).optional(),
  eventType: z.string().optional(),
  dateFrom: z.string().datetime('Invalid date format').optional(),
  dateTo: z.string().datetime('Invalid date format').optional(),
  search: z.string().max(100, 'Search term too long').optional(),
});

export const invitationFilterSchema = z.object({
  eventId: z.string().uuid('Invalid event ID').optional(),
  status: z.enum(['pending', 'sent', 'delivered']).optional(),
  rsvpStatus: z.enum(['pending', 'attending', 'not_attending', 'maybe']).optional(),
  search: z.string().max(100, 'Search term too long').optional(),
});

// Analytics schemas
export const analyticsSchema = z.object({
  eventId: z.string().uuid('Invalid event ID'),
  startDate: z.string().datetime('Invalid date format').optional(),
  endDate: z.string().datetime('Invalid date format').optional(),
  metrics: z.array(z.enum(['views', 'rsvps', 'shares', 'checkins'])).optional(),
});

// Template validation schemas
export const createTemplateSchema = z.object({
  name: z.string().min(1, 'Template name is required').max(100, 'Name too long'),
  description: z.string().max(1000, 'Description too long').optional(),
  eventType: z.enum(['wedding', 'birthday', 'corporate', 'party', 'meeting', 'other']),
  thumbnailUrl: z.string().url('Invalid thumbnail URL').optional(),
  previewImageUrl: z.string().url('Invalid preview image URL').optional(),
  category: z.string().min(1, 'Category is required').max(50, 'Category too long'),
  isPremium: z.boolean().default(false),
  sortOrder: z.number().int().nonnegative().default(0),
  metadata: z.record(z.any()).optional(),
});

// Validation helper function
export const validateInput = (schema: z.ZodSchema) => {
  return (data: any) => {
    try {
      return schema.parse(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const formattedErrors = error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message,
        }));
        throw new Error(`Validation failed: ${formattedErrors.map(e => `${e.field}: ${e.message}`).join(', ')}`);
      }
      throw error;
    }
  };
};

// Export types
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type UpdateInvitationInput = z.infer<typeof updateInvitationSchema>;
export type CreateGuestInput = z.infer<typeof createGuestSchema>;
export type UpdateGuestInput = z.infer<typeof updateGuestSchema>;
export type RsvpInput = z.infer<typeof rsvpSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type PaymentPackageInput = z.infer<typeof paymentPackageSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type PaginationInput = z.infer<typeof paginationSchema>;
export type EventFilterInput = z.infer<typeof eventFilterSchema>;
export type InvitationFilterInput = z.infer<typeof invitationFilterSchema>;
export type AnalyticsInput = z.infer<typeof analyticsSchema>;
export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;
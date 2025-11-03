import { pgTable, uuid, text, timestamp, boolean, decimal, integer, jsonb, index } from "drizzle-orm/pg-core";
import { user } from "./auth";

// Events table - Main event/invitation data
export const event = pgTable("event", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    eventType: text("event_type").notNull(), // wedding, birthday, corporate, etc.
    eventDate: timestamp("event_date", { withTimezone: true }).notNull(),
    eventTime: text("event_time"), // HH:MM format
    timezone: text("timezone").notNull().default("UTC"),
    venue: text("venue"),
    venueAddress: text("venue_address"),
    venueLat: decimal("venue_lat", { precision: 10, scale: 8 }),
    venueLng: decimal("venue_lng", { precision: 11, scale: 8 }),
    coverImageUrl: text("cover_image_url"),
    theme: text("theme"), // theme template name
    isPublished: boolean("is_published").default(false).notNull(),
    maxGuests: integer("max_guests"),
    rsvpDeadline: timestamp("rsvp_deadline", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    userIdIdx: index("event_user_id_idx").on(table.userId),
    eventDateIdx: index("event_date_idx").on(table.eventDate),
    publishedIdx: index("event_published_idx").on(table.isPublished),
}));

// Invitations table - Individual invitation instances
export const invitation = pgTable("invitation", {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").notNull().references(() => event.id, { onDelete: "cascade" }),
    recipientName: text("recipient_name").notNull(),
    recipientEmail: text("recipient_email"),
    recipientPhone: text("recipient_phone"),
    personalMessage: text("personal_message"),
    qrCode: text("qr_code").unique(), // QR code for invitation
    publicUrl: text("public_url").unique(), // URL for public access
    isSent: boolean("is_sent").default(false).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewCount: integer("view_count").default(0).notNull(),
    lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    eventIdIdx: index("invitation_event_id_idx").on(table.eventId),
    publicUrlIdx: index("invitation_public_url_idx").on(table.publicUrl),
    qrCodeIdx: index("invitation_qr_code_idx").on(table.qrCode),
}));

// Guests table - Guest responses and details
export const guest = pgTable("guest", {
    id: uuid("id").primaryKey().defaultRandom(),
    invitationId: uuid("invitation_id").notNull().references(() => invitation.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    isPrimaryGuest: boolean("is_primary_guest").default(false).notNull(),
    rsvpStatus: text("rsvp_status").notNull().default("pending"), // pending, attending, not_attending, maybe
    dietaryRestrictions: text("dietary_restrictions"),
    specialRequests: text("special_requests"),
    plusOne: boolean("plus_one").default(false).notNull(),
    plusOneName: text("plus_one_name"),
    plusOneRsvpStatus: text("plus_one_rsvp_status").default("pending"),
    checkedIn: boolean("checked_in").default(false).notNull(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    invitationIdIdx: index("guest_invitation_id_idx").on(table.invitationId),
    rsvpStatusIdx: index("guest_rsvp_status_idx").on(table.rsvpStatus),
}));

// Payment packages for different subscription tiers
export const paymentPackage = pgTable("payment_package", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("IDR"),
    maxEvents: integer("max_events"),
    maxInvitationsPerEvent: integer("max_invitations_per_event"),
    features: jsonb("features").notNull(), // JSON array of features
    isActive: boolean("is_active").default(true).notNull(),
    stripePriceId: text("stripe_price_id"),
    xenditPriceId: text("xendit_price_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// User subscriptions
export const subscription = pgTable("subscription", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    packageId: uuid("package_id").notNull().references(() => paymentPackage.id),
    status: text("status").notNull().default("active"), // active, cancelled, expired, past_due
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }).notNull(),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    xenditSubscriptionId: text("xendit_subscription_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    userIdIdx: index("subscription_user_id_idx").on(table.userId),
    xenditSubscriptionIdIdx: index("subscription_xendit_id_idx").on(table.xenditSubscriptionId),
}));

// Payment records
export const payment = pgTable("payment", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => subscription.id, { onDelete: "set null" }),
    xenditInvoiceId: text("xendit_invoice_id").unique(),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("IDR"),
    status: text("status").notNull().default("pending"), // pending, paid, failed, expired, refunded
    paymentMethod: text("payment_method"), // virtual_account, ewallet, credit_card, etc.
    paymentChannel: text("payment_channel"), // BCA, BNI, Mandiri, GO_PAY, OVO, etc.
    paidAt: timestamp("paid_at", { withTimezone: true }),
    expiredAt: timestamp("expired_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    xenditResponse: jsonb("xendit_response"), // Store Xendit webhook response
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    userIdIdx: index("payment_user_id_idx").on(table.userId),
    xenditInvoiceIdIdx: index("payment_xendit_invoice_id_idx").on(table.xenditInvoiceId),
    statusIdx: index("payment_status_idx").on(table.status),
}));

// Event templates for quick setup
export const eventTemplate = pgTable("event_template", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    eventType: text("event_type").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    previewImageUrl: text("preview_image_url"),
    category: text("category").notNull(),
    isPremium: boolean("is_premium").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    metadata: jsonb("metadata"), // Template configuration, custom fields, etc.
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    eventTypeIdx: index("event_template_event_type_idx").on(table.eventType),
    categoryIdx: index("event_template_category_idx").on(table.category),
    isPremiumIdx: index("event_template_is_premium_idx").on(table.isPremium),
}));

// Analytics for tracking invitation views, RSVPs, etc.
export const analytics = pgTable("analytics", {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").notNull().references(() => event.id, { onDelete: "cascade" }),
    invitationId: uuid("invitation_id").references(() => invitation.id, { onDelete: "set null" }),
    eventType: text("event_type").notNull(), // view, rsvp, share, etc.
    eventData: jsonb("event_data"), // Additional event data
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    referer: text("referer"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
    eventIdIdx: index("analytics_event_id_idx").on(table.eventId),
    invitationIdIdx: index("analytics_invitation_id_idx").on(table.invitationId),
    eventTypeIdx: index("analytics_event_type_idx").on(table.eventType),
    createdAtIdx: index("analytics_created_at_idx").on(table.createdAt),
}));

// Export all types
export type Event = typeof event.$inferSelect;
export type NewEvent = typeof event.$inferInsert;
export type Invitation = typeof invitation.$inferSelect;
export type NewInvitation = typeof invitation.$inferInsert;
export type Guest = typeof guest.$inferSelect;
export type NewGuest = typeof guest.$inferInsert;
export type PaymentPackage = typeof paymentPackage.$inferSelect;
export type NewPaymentPackage = typeof paymentPackage.$inferInsert;
export type Subscription = typeof subscription.$inferSelect;
export type NewSubscription = typeof subscription.$inferInsert;
export type Payment = typeof payment.$inferSelect;
export type NewPayment = typeof payment.$inferInsert;
export type EventTemplate = typeof eventTemplate.$inferSelect;
export type NewEventTemplate = typeof eventTemplate.$inferInsert;
export type Analytics = typeof analytics.$inferSelect;
export type NewAnalytics = typeof analytics.$inferInsert;
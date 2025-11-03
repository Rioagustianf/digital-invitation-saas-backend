import { db } from '../../db';
import { invitation, event, guest, analytics } from '../../db/schema';
import { eq, and, desc, asc, ilike, count } from 'drizzle-orm';
import { NewInvitation, UpdateInvitation, Invitation } from '../../db/schema/invitation';
import { validateInput, createInvitationSchema, updateInvitationSchema, paginationSchema, invitationFilterSchema } from '../utils/validation';
import { setCache, getCache, deleteCache, cacheKeys, invalidatePattern } from '../config/redis';
import { logger } from '../utils/logger';
import { NotFoundError, ConflictError } from '../middleware/errorHandler';
import { v4 as uuidv4 } from 'uuid';
import QRCode from 'qrcode';

export class InvitationService {
  // Generate unique public URL and QR code
  static generateInvitationUrls(): { publicUrl: string; qrCode: string } {
    const publicId = uuidv4().replace(/-/g, '').substring(0, 12);
    return {
      publicUrl: publicId,
      qrCode: `INV-${publicId.toUpperCase()}`,
    };
  }

  // Create a new invitation
  static async createInvitation(userId: string, invitationData: NewInvitation): Promise<Invitation> {
    try {
      const validatedData = validateInput(createInvitationSchema)(invitationData);

      // Verify event ownership
      const [eventData] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, validatedData.eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData) {
        throw new NotFoundError('Event not found or access denied');
      }

      // Check max guests limit if set
      if (eventData.maxGuests) {
        const [{ currentCount }] = await db
          .select({ currentCount: count(invitation.id) })
          .from(invitation)
          .where(eq(invitation.eventId, validatedData.eventId));

        if (currentCount >= eventData.maxGuests) {
          throw new ConflictError('Maximum number of invitations reached for this event');
        }
      }

      const urls = this.generateInvitationUrls();

      const newInvitation = {
        ...validatedData,
        id: uuidv4(),
        publicUrl: urls.publicUrl,
        qrCode: urls.qrCode,
      };

      const [createdInvitation] = await db
        .insert(invitation)
        .values(newInvitation)
        .returning();

      // Clear caches
      await deleteCache(cacheKeys.eventInvitations(validatedData.eventId));

      logger.info(`Invitation created: ${createdInvitation.id} for event: ${validatedData.eventId}`);
      return createdInvitation;
    } catch (error) {
      logger.error('Create invitation error:', error);
      throw error;
    }
  }

  // Get invitations for an event with pagination and filtering
  static async getEventInvitations(
    userId: string,
    eventId: string,
    filters: any = {},
    pagination: any = {}
  ): Promise<{ invitations: Invitation[]; total: number; page: number; totalPages: number }> {
    try {
      // Verify event ownership
      const [eventData] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData) {
        throw new NotFoundError('Event not found or access denied');
      }

      const validatedFilters = validateInput(invitationFilterSchema)({ ...filters, eventId });
      const validatedPagination = validateInput(paginationSchema)(pagination);

      const cacheKey = `event:${eventId}:invitations:${JSON.stringify({ ...validatedFilters, ...validatedPagination })}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      let whereConditions = [eq(invitation.eventId, eventId)];

      // Apply additional filters
      if (validatedFilters.status) {
        if (validatedFilters.status === 'sent') {
          whereConditions.push(eq(invitation.isSent, true));
        } else if (validatedFilters.status === 'pending') {
          whereConditions.push(eq(invitation.isSent, false));
        }
      }

      if (validatedFilters.search) {
        whereConditions.push(ilike(invitation.recipientName, `%${validatedFilters.search}%`));
      }

      // Get total count
      const [{ total }] = await db
        .select({ total: count() })
        .from(invitation)
        .where(and(...whereConditions));

      // Apply sorting
      let orderBy;
      if (validatedPagination.sortBy === 'recipientName') {
        orderBy = validatedPagination.sortOrder === 'asc' ? asc(invitation.recipientName) : desc(invitation.recipientName);
      } else {
        orderBy = desc(invitation.createdAt);
      }

      // Get paginated results
      const offset = (validatedPagination.page - 1) * validatedPagination.limit;
      const invitations = await db
        .select()
        .from(invitation)
        .where(and(...whereConditions))
        .orderBy(orderBy)
        .limit(validatedPagination.limit)
        .offset(offset);

      const result = {
        invitations,
        total,
        page: validatedPagination.page,
        totalPages: Math.ceil(total / validatedPagination.limit),
      };

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get event invitations error:', error);
      throw error;
    }
  }

  // Get a single invitation by ID (user must own the event)
  static async getInvitationById(userId: string, invitationId: string): Promise<Invitation> {
    try {
      const cacheKey = `invitation:${invitationId}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        // Verify ownership by checking event
        const [eventData] = await db
          .select({ userId: event.userId })
          .from(event)
          .where(eq(event.id, cached.eventId))
          .limit(1);

        if (eventData?.userId === userId) {
          return cached;
        }
      }

      const [invitationData] = await db
        .select({
          ...invitation,
          eventUserId: event.userId,
        })
        .from(invitation)
        .innerJoin(event, eq(invitation.eventId, event.id))
        .where(and(eq(invitation.id, invitationId), eq(event.userId, userId)))
        .limit(1);

      if (!invitationData) {
        throw new NotFoundError('Invitation not found or access denied');
      }

      // Remove eventUserId from the result
      const { eventUserId, ...result } = invitationData;

      // Cache the result
      await setCache(cacheKey, result, 600); // 10 minutes cache

      return result;
    } catch (error) {
      logger.error('Get invitation by ID error:', error);
      throw error;
    }
  }

  // Get public invitation by public URL (no authentication required)
  static async getPublicInvitation(publicUrl: string): Promise<any> {
    try {
      const cacheKey = cacheKeys.invitation(publicUrl);

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      const [invitationData] = await db
        .select({
          id: invitation.id,
          title: event.title,
          description: event.description,
          eventType: event.eventType,
          eventDate: event.eventDate,
          eventTime: event.eventTime,
          timezone: event.timezone,
          venue: event.venue,
          venueAddress: event.venueAddress,
          venueLat: event.venueLat,
          venueLng: event.venueLng,
          coverImageUrl: event.coverImageUrl,
          theme: event.theme,
          recipientName: invitation.recipientName,
          personalMessage: invitation.personalMessage,
          rsvpDeadline: event.rsvpDeadline,
        })
        .from(invitation)
        .innerJoin(event, eq(invitation.eventId, event.id))
        .where(and(
          eq(invitation.publicUrl, publicUrl),
          eq(event.isPublished, true)
        ))
        .limit(1);

      if (!invitationData) {
        throw new NotFoundError('Invitation not found');
      }

      // Track view
      await this.trackInvitationView(invitationData.id);

      // Cache the result
      await setCache(cacheKey, invitationData, 1800); // 30 minutes cache

      return invitationData;
    } catch (error) {
      logger.error('Get public invitation error:', error);
      throw error;
    }
  }

  // Update an invitation
  static async updateInvitation(userId: string, invitationId: string, updateData: UpdateInvitation): Promise<Invitation> {
    try {
      const validatedData = validateInput(updateInvitationSchema)(updateData);

      // Check if invitation exists and user owns the event
      const existingInvitation = await this.getInvitationById(userId, invitationId);

      const [updatedInvitation] = await db
        .update(invitation)
        .set({
          ...validatedData,
          updatedAt: new Date(),
        })
        .where(eq(invitation.id, invitationId))
        .returning();

      // Clear caches
      await deleteCache(`invitation:${invitationId}`);
      await deleteCache(cacheKeys.invitation(updatedInvitation.publicUrl));
      await deleteCache(cacheKeys.eventInvitations(updatedInvitation.eventId));

      logger.info(`Invitation updated: ${invitationId} by user: ${userId}`);
      return updatedInvitation;
    } catch (error) {
      logger.error('Update invitation error:', error);
      throw error;
    }
  }

  // Delete an invitation
  static async deleteInvitation(userId: string, invitationId: string): Promise<void> {
    try {
      const existingInvitation = await this.getInvitationById(userId, invitationId);

      await db.delete(invitation).where(eq(invitation.id, invitationId));

      // Clear caches
      await deleteCache(`invitation:${invitationId}`);
      await deleteCache(cacheKeys.invitation(existingInvitation.publicUrl));
      await deleteCache(cacheKeys.eventInvitations(existingInvitation.eventId));

      logger.info(`Invitation deleted: ${invitationId} by user: ${userId}`);
    } catch (error) {
      logger.error('Delete invitation error:', error);
      throw error;
    }
  }

  // Mark invitation as sent
  static async markAsSent(userId: string, invitationId: string): Promise<Invitation> {
    try {
      const existingInvitation = await this.getInvitationById(userId, invitationId);

      const [updatedInvitation] = await db
        .update(invitation)
        .set({
          isSent: true,
          sentAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(invitation.id, invitationId))
        .returning();

      // Clear caches
      await deleteCache(`invitation:${invitationId}`);
      await deleteCache(cacheKeys.eventInvitations(updatedInvitation.eventId));

      logger.info(`Invitation marked as sent: ${invitationId}`);
      return updatedInvitation;
    } catch (error) {
      logger.error('Mark invitation as sent error:', error);
      throw error;
    }
  }

  // Bulk create invitations
  static async bulkCreateInvitations(userId: string, eventId: string, invitationsData: NewInvitation[]): Promise<Invitation[]> {
    try {
      // Verify event ownership
      const [eventData] = await db
        .select({ maxGuests: event.maxGuests })
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData) {
        throw new NotFoundError('Event not found or access denied');
      }

      // Check current invitation count
      const [{ currentCount }] = await db
        .select({ currentCount: count(invitation.id) })
        .from(invitation)
        .where(eq(invitation.eventId, eventId));

      if (eventData.maxGuests && currentCount + invitationsData.length > eventData.maxGuests) {
        throw new ConflictError('Bulk creation would exceed maximum invitations limit');
      }

      const newInvitations = invitationsData.map(data => {
        const urls = this.generateInvitationUrls();
        return {
          ...validateInput(createInvitationSchema)(data),
          id: uuidv4(),
          eventId,
          publicUrl: urls.publicUrl,
          qrCode: urls.qrCode,
        };
      });

      const createdInvitations = await db
        .insert(invitation)
        .values(newInvitations)
        .returning();

      // Clear caches
      await deleteCache(cacheKeys.eventInvitations(eventId));

      logger.info(`Bulk created ${createdInvitations.length} invitations for event: ${eventId}`);
      return createdInvitations;
    } catch (error) {
      logger.error('Bulk create invitations error:', error);
      throw error;
    }
  }

  // Track invitation view for analytics
  private static async trackInvitationView(invitationId: string): Promise<void> {
    try {
      await db.insert(analytics).values({
        id: uuidv4(),
        invitationId,
        eventId: (await db.select({ eventId: invitation.eventId }).from(invitation).where(eq(invitation.id, invitationId)).limit(1))[0]?.eventId,
        eventType: 'view',
        createdAt: new Date(),
      });
    } catch (error) {
      logger.error('Track invitation view error:', error);
      // Don't throw error, just log it
    }
  }

  // Generate QR code image
  static async generateQRCodeImage(publicUrl: string, baseUrl: string): Promise<string> {
    try {
      const invitationUrl = `${baseUrl}/invite/${publicUrl}`;
      const qrCodeDataUrl = await QRCode.toDataURL(invitationUrl, {
        width: 256,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });
      return qrCodeDataUrl;
    } catch (error) {
      logger.error('Generate QR code error:', error);
      throw error;
    }
  }
}
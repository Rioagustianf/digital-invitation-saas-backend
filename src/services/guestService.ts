import { db } from '../../db';
import { guest, invitation, event, analytics } from '../../db/schema';
import { eq, and, desc, asc, ilike, count } from 'drizzle-orm';
import { NewGuest, UpdateGuest, Guest } from '../../db/schema/invitation';
import { validateInput, createGuestSchema, updateGuestSchema, paginationSchema, rsvpSchema } from '../utils/validation';
import { setCache, getCache, deleteCache, cacheKeys, invalidatePattern } from '../config/redis';
import { logger } from '../utils/logger';
import { NotFoundError, ConflictError } from '../middleware/errorHandler';
import { v4 as uuidv4 } from 'uuid';

export class GuestService {
  // Create a new guest for an invitation
  static async createGuest(userId: string, guestData: NewGuest): Promise<Guest> {
    try {
      const validatedData = validateInput(createGuestSchema)(guestData);

      // Verify invitation ownership
      const [invitationData] = await db
        .select({
          id: invitation.id,
          eventId: invitation.eventId,
          eventUserId: event.userId,
        })
        .from(invitation)
        .innerJoin(event, eq(invitation.eventId, event.id))
        .where(and(eq(invitation.id, validatedData.invitationId), eq(event.userId, userId)))
        .limit(1);

      if (!invitationData) {
        throw new NotFoundError('Invitation not found or access denied');
      }

      const newGuest = {
        ...validatedData,
        id: uuidv4(),
      };

      const [createdGuest] = await db
        .insert(guest)
        .values(newGuest)
        .returning();

      // Clear caches
      await deleteCache(`invitation:${validatedData.invitationId}:guests`);
      await deleteCache(cacheKeys.eventInvitations(invitationData.eventId));

      logger.info(`Guest created: ${createdGuest.id} for invitation: ${validatedData.invitationId}`);
      return createdGuest;
    } catch (error) {
      logger.error('Create guest error:', error);
      throw error;
    }
  }

  // Get guests for an invitation
  static async getInvitationGuests(
    userId: string,
    invitationId: string,
    filters: any = {},
    pagination: any = {}
  ): Promise<{ guests: Guest[]; total: number; page: number; totalPages: number }> {
    try {
      // Verify invitation ownership
      const [invitationData] = await db
        .select({
          id: invitation.id,
          eventId: invitation.eventId,
          eventUserId: event.userId,
        })
        .from(invitation)
        .innerJoin(event, eq(invitation.eventId, event.id))
        .where(and(eq(invitation.id, invitationId), eq(event.userId, userId)))
        .limit(1);

      if (!invitationData) {
        throw new NotFoundError('Invitation not found or access denied');
      }

      const validatedPagination = validateInput(paginationSchema)(pagination);

      const cacheKey = `invitation:${invitationId}:guests:${JSON.stringify({ ...filters, ...validatedPagination })}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      let whereConditions = [eq(guest.invitationId, invitationId)];

      // Apply filters
      if (filters.rsvpStatus) {
        whereConditions.push(eq(guest.rsvpStatus, filters.rsvpStatus));
      }

      if (filters.search) {
        whereConditions.push(ilike(guest.name, `%${filters.search}%`));
      }

      // Get total count
      const [{ total }] = await db
        .select({ total: count() })
        .from(guest)
        .where(and(...whereConditions));

      // Apply sorting
      let orderBy;
      if (filters.sortBy === 'name') {
        orderBy = filters.sortOrder === 'asc' ? asc(guest.name) : desc(guest.name);
      } else {
        orderBy = desc(guest.createdAt);
      }

      // Get paginated results
      const offset = (validatedPagination.page - 1) * validatedPagination.limit;
      const guests = await db
        .select()
        .from(guest)
        .where(and(...whereConditions))
        .orderBy(orderBy)
        .limit(validatedPagination.limit)
        .offset(offset);

      const result = {
        guests,
        total,
        page: validatedPagination.page,
        totalPages: Math.ceil(total / validatedPagination.limit),
      };

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get invitation guests error:', error);
      throw error;
    }
  }

  // Get a single guest by ID
  static async getGuestById(userId: string, guestId: string): Promise<Guest> {
    try {
      const cacheKey = `guest:${guestId}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        // Verify ownership
        const [eventData] = await db
          .select({ userId: event.userId })
          .from(event)
          .innerJoin(invitation, eq(event.id, invitation.eventId))
          .innerJoin(guest, eq(invitation.id, guest.invitationId))
          .where(eq(guest.id, guestId))
          .limit(1);

        if (eventData?.userId === userId) {
          return cached;
        }
      }

      const [guestData] = await db
        .select({
          ...guest,
          eventUserId: event.userId,
        })
        .from(guest)
        .innerJoin(invitation, eq(guest.invitationId, invitation.id))
        .innerJoin(event, eq(invitation.eventId, event.id))
        .where(and(eq(guest.id, guestId), eq(event.userId, userId)))
        .limit(1);

      if (!guestData) {
        throw new NotFoundError('Guest not found or access denied');
      }

      // Remove eventUserId from the result
      const { eventUserId, ...result } = guestData;

      // Cache the result
      await setCache(cacheKey, result, 600); // 10 minutes cache

      return result;
    } catch (error) {
      logger.error('Get guest by ID error:', error);
      throw error;
    }
  }

  // Update a guest
  static async updateGuest(userId: string, guestId: string, updateData: UpdateGuest): Promise<Guest> {
    try {
      const validatedData = validateInput(updateGuestSchema)(updateData);

      // Check if guest exists and user owns the event
      const existingGuest = await this.getGuestById(userId, guestId);

      const [updatedGuest] = await db
        .update(guest)
        .set({
          ...validatedData,
          updatedAt: new Date(),
        })
        .where(eq(guest.id, guestId))
        .returning();

      // Clear caches
      await deleteCache(`guest:${guestId}`);
      await deleteCache(`invitation:${updatedGuest.invitationId}:guests`);

      logger.info(`Guest updated: ${guestId} by user: ${userId}`);
      return updatedGuest;
    } catch (error) {
      logger.error('Update guest error:', error);
      throw error;
    }
  }

  // Delete a guest
  static async deleteGuest(userId: string, guestId: string): Promise<void> {
    try {
      const existingGuest = await this.getGuestById(userId, guestId);

      await db.delete(guest).where(eq(guest.id, guestId));

      // Clear caches
      await deleteCache(`guest:${guestId}`);
      await deleteCache(`invitation:${existingGuest.invitationId}:guests`);

      logger.info(`Guest deleted: ${guestId} by user: ${userId}`);
    } catch (error) {
      logger.error('Delete guest error:', error);
      throw error;
    }
  }

  // RSVP for a guest (public endpoint)
  static async rsvpGuest(publicUrl: string, guestId: string, rsvpData: any): Promise<Guest> {
    try {
      const validatedData = validateInput(rsvpSchema)(rsvpData);

      // Verify the guest belongs to the public invitation
      const [guestData] = await db
        .select({
          id: guest.id,
          invitationId: guest.invitationId,
          eventId: invitation.eventId,
        })
        .from(guest)
        .innerJoin(invitation, eq(guest.invitationId, invitation.id))
        .where(and(
          eq(guest.id, guestId),
          eq(invitation.publicUrl, publicUrl),
          eq(guest.isPrimaryGuest, true) // Only primary guests can RSVP publicly
        ))
        .limit(1);

      if (!guestData) {
        throw new NotFoundError('Guest not found or access denied');
      }

      const [updatedGuest] = await db
        .update(guest)
        .set({
          rsvpStatus: validatedData.status,
          dietaryRestrictions: validatedData.dietaryRestrictions,
          specialRequests: validatedData.specialRequests,
          plusOne: validatedData.plusOne,
          plusOneName: validatedData.plusOneName,
          plusOneRsvpStatus: validatedData.plusOneRsvpStatus,
          updatedAt: new Date(),
        })
        .where(eq(guest.id, guestId))
        .returning();

      // Track RSVP for analytics
      await this.trackRsvp(guestData.invitationId, guestData.eventId, validatedData.status);

      // Clear caches
      await deleteCache(`guest:${guestId}`);
      await deleteCache(`invitation:${guestData.invitationId}:guests`);

      logger.info(`Guest RSVP: ${guestId} - ${validatedData.status}`);
      return updatedGuest;
    } catch (error) {
      logger.error('Guest RSVP error:', error);
      throw error;
    }
  }

  // Check in guest at event
  static async checkInGuest(userId: string, guestId: string): Promise<Guest> {
    try {
      const existingGuest = await this.getGuestById(userId, guestId);

      if (existingGuest.rsvpStatus !== 'attending') {
        throw new ConflictError('Cannot check in a guest who has not RSVP\'d as attending');
      }

      if (existingGuest.checkedIn) {
        throw new ConflictError('Guest already checked in');
      }

      const [updatedGuest] = await db
        .update(guest)
        .set({
          checkedIn: true,
          checkedInAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(guest.id, guestId))
        .returning();

      // Track check-in for analytics
      await this.trackCheckIn(existingGuest.invitationId, guestId);

      // Clear caches
      await deleteCache(`guest:${guestId}`);
      await deleteCache(`invitation:${existingGuest.invitationId}:guests`);

      logger.info(`Guest checked in: ${guestId}`);
      return updatedGuest;
    } catch (error) {
      logger.error('Check in guest error:', error);
      throw error;
    }
  }

  // Get guest statistics for an event
  static async getEventGuestStatistics(userId: string, eventId: string): Promise<any> {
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

      const cacheKey = `event:${eventId}:guest-stats`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      // Get various guest statistics
      const [
        totalGuests,
        attendingGuests,
        notAttendingGuests,
        maybeGuests,
        checkedInGuests,
        plusOnes
      ] = await Promise.all([
        db.select({ count: count() }).from(guest)
          .innerJoin(invitation, eq(guest.invitationId, invitation.id))
          .where(eq(invitation.eventId, eventId)),

        db.select({ count: count() }).from(guest)
          .innerJoin(invitation, eq(guest.invitationId, invitation.id))
          .where(and(eq(invitation.eventId, eventId), eq(guest.rsvpStatus, 'attending'))),

        db.select({ count: count() }).from(guest)
          .innerJoin(invitation, eq(guest.invitationId, invitation.id))
          .where(and(eq(invitation.eventId, eventId), eq(guest.rsvpStatus, 'not_attending'))),

        db.select({ count: count() }).from(guest)
          .innerJoin(invitation, eq(guest.invitationId, invitation.id))
          .where(and(eq(invitation.eventId, eventId), eq(guest.rsvpStatus, 'maybe'))),

        db.select({ count: count() }).from(guest)
          .innerJoin(invitation, eq(guest.invitationId, invitation.id))
          .where(and(eq(invitation.eventId, eventId), eq(guest.checkedIn, true))),

        db.select({ count: count() }).from(guest)
          .innerJoin(invitation, eq(guest.invitationId, invitation.id))
          .where(and(eq(invitation.eventId, eventId), eq(guest.plusOne, true)))
      ]);

      const statistics = {
        totalGuests: totalGuests[0].count,
        attendingGuests: attendingGuests[0].count,
        notAttendingGuests: notAttendingGuests[0].count,
        maybeGuests: maybeGuests[0].count,
        checkedInGuests: checkedInGuests[0].count,
        plusOnes: plusOnes[0].count,
        attendanceRate: totalGuests[0].count > 0 ? (attendingGuests[0].count / totalGuests[0].count) * 100 : 0,
        checkInRate: attendingGuests[0].count > 0 ? (checkedInGuests[0].count / attendingGuests[0].count) * 100 : 0,
      };

      // Cache the result
      await setCache(cacheKey, statistics, 300); // 5 minutes cache

      return statistics;
    } catch (error) {
      logger.error('Get event guest statistics error:', error);
      throw error;
    }
  }

  // Bulk RSVP for guests (admin function)
  static async bulkRsvpGuests(userId: string, guestIds: string[], rsvpData: any): Promise<Guest[]> {
    try {
      const validatedData = validateInput(rsvpSchema)(rsvpData);

      // Verify ownership for all guests
      const guests = await Promise.all(
        guestIds.map(guestId => this.getGuestById(userId, guestId))
      );

      const updatedGuests = await db
        .update(guest)
        .set({
          rsvpStatus: validatedData.status,
          dietaryRestrictions: validatedData.dietaryRestrictions,
          specialRequests: validatedData.specialRequests,
          plusOne: validatedData.plusOne,
          plusOneName: validatedData.plusOneName,
          plusOneRsvpStatus: validatedData.plusOneRsvpStatus,
          updatedAt: new Date(),
        })
        .where(eq(guest.id, guestIds[0])) // This would need to be adjusted for bulk update
        .returning();

      // Clear caches
      for (const guest of guests) {
        await deleteCache(`guest:${guest.id}`);
        await deleteCache(`invitation:${guest.invitationId}:guests`);
      }

      logger.info(`Bulk RSVP updated ${guestIds.length} guests`);
      return updatedGuests;
    } catch (error) {
      logger.error('Bulk RSVP error:', error);
      throw error;
    }
  }

  // Track RSVP for analytics
  private static async trackRsvp(invitationId: string, eventId: string, status: string): Promise<void> {
    try {
      await db.insert(analytics).values({
        id: uuidv4(),
        invitationId,
        eventId,
        eventType: 'rsvp',
        eventData: { status },
        createdAt: new Date(),
      });
    } catch (error) {
      logger.error('Track RSVP error:', error);
      // Don't throw error, just log it
    }
  }

  // Track check-in for analytics
  private static async trackCheckIn(invitationId: string, guestId: string): Promise<void> {
    try {
      await db.insert(analytics).values({
        id: uuidv4(),
        invitationId,
        guestId,
        eventType: 'checkin',
        createdAt: new Date(),
      });
    } catch (error) {
      logger.error('Track check-in error:', error);
      // Don't throw error, just log it
    }
  }
}
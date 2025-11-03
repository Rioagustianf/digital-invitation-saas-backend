import { db } from '../../db';
import { event, invitation, analytics } from '../../db/schema';
import { eq, and, desc, asc, ilike, gte, lte, count } from 'drizzle-orm';
import { NewEvent, UpdateEvent, Event } from '../../db/schema/invitation';
import { validateInput, createEventSchema, updateEventSchema, paginationSchema, eventFilterSchema } from '../utils/validation';
import { setCache, getCache, deleteCache, cacheKeys, invalidatePattern } from '../config/redis';
import { logger } from '../utils/logger';
import { NotFoundError, ConflictError } from '../middleware/errorHandler';
import { v4 as uuidv4 } from 'uuid';

export class EventService {
  // Create a new event
  static async createEvent(userId: string, eventData: NewEvent): Promise<Event> {
    try {
      const validatedData = validateInput(createEventSchema)(eventData);

      const newEvent = {
        ...validatedData,
        userId,
        id: uuidv4(),
      };

      const [createdEvent] = await db
        .insert(event)
        .values(newEvent)
        .returning();

      // Clear user events cache
      await deleteCache(cacheKeys.userEvents(userId));

      logger.info(`Event created: ${createdEvent.id} by user: ${userId}`);
      return createdEvent;
    } catch (error) {
      logger.error('Create event error:', error);
      throw error;
    }
  }

  // Get events for a user with pagination and filtering
  static async getUserEvents(
    userId: string,
    filters: any = {},
    pagination: any = {}
  ): Promise<{ events: Event[]; total: number; page: number; totalPages: number }> {
    try {
      const validatedFilters = validateInput(eventFilterSchema)(filters);
      const validatedPagination = validateInput(paginationSchema)(pagination);

      const cacheKey = `user:${userId}:events:${JSON.stringify({ ...validatedFilters, ...validatedPagination })}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      let whereConditions = [eq(event.userId, userId)];

      // Apply filters
      if (validatedFilters.status) {
        if (validatedFilters.status === 'published') {
          whereConditions.push(eq(event.isPublished, true));
        } else if (validatedFilters.status === 'draft') {
          whereConditions.push(eq(event.isPublished, false));
        }
      }

      if (validatedFilters.eventType) {
        whereConditions.push(eq(event.eventType, validatedFilters.eventType));
      }

      if (validatedFilters.dateFrom) {
        whereConditions.push(gte(event.eventDate, new Date(validatedFilters.dateFrom)));
      }

      if (validatedFilters.dateTo) {
        whereConditions.push(lte(event.eventDate, new Date(validatedFilters.dateTo)));
      }

      if (validatedFilters.search) {
        whereConditions.push(ilike(event.title, `%${validatedFilters.search}%`));
      }

      // Get total count
      const [{ total }] = await db
        .select({ total: count() })
        .from(event)
        .where(and(...whereConditions));

      // Apply sorting
      let orderBy;
      if (validatedPagination.sortBy === 'title') {
        orderBy = validatedPagination.sortOrder === 'asc' ? asc(event.title) : desc(event.title);
      } else if (validatedPagination.sortBy === 'eventDate') {
        orderBy = validatedPagination.sortOrder === 'asc' ? asc(event.eventDate) : desc(event.eventDate);
      } else {
        orderBy = desc(event.updatedAt);
      }

      // Get paginated results
      const offset = (validatedPagination.page - 1) * validatedPagination.limit;
      const events = await db
        .select()
        .from(event)
        .where(and(...whereConditions))
        .orderBy(orderBy)
        .limit(validatedPagination.limit)
        .offset(offset);

      const result = {
        events,
        total,
        page: validatedPagination.page,
        totalPages: Math.ceil(total / validatedPagination.limit),
      };

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get user events error:', error);
      throw error;
    }
  }

  // Get a single event by ID (user must be the owner)
  static async getEventById(userId: string, eventId: string): Promise<Event> {
    try {
      const cacheKey = `event:${eventId}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached && cached.userId === userId) {
        return cached;
      }

      const [eventData] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData) {
        throw new NotFoundError('Event not found');
      }

      // Cache the result
      await setCache(cacheKey, eventData, 600); // 10 minutes cache

      return eventData;
    } catch (error) {
      logger.error('Get event by ID error:', error);
      throw error;
    }
  }

  // Update an event
  static async updateEvent(userId: string, eventId: string, updateData: UpdateEvent): Promise<Event> {
    try {
      const validatedData = validateInput(updateEventSchema)(updateData);

      // Check if event exists and user owns it
      const existingEvent = await this.getEventById(userId, eventId);

      const [updatedEvent] = await db
        .update(event)
        .set({
          ...validatedData,
          updatedAt: new Date(),
        })
        .where(eq(event.id, eventId))
        .returning();

      // Clear caches
      await deleteCache(`event:${eventId}`);
      await deleteCache(cacheKeys.userEvents(userId));
      await invalidatePattern(`event:${eventId}:*`);

      logger.info(`Event updated: ${eventId} by user: ${userId}`);
      return updatedEvent;
    } catch (error) {
      logger.error('Update event error:', error);
      throw error;
    }
  }

  // Delete an event
  static async deleteEvent(userId: string, eventId: string): Promise<void> {
    try {
      // Check if event exists and user owns it
      const existingEvent = await this.getEventById(userId, eventId);

      await db.delete(event).where(eq(event.id, eventId));

      // Clear all related caches
      await deleteCache(`event:${eventId}`);
      await deleteCache(cacheKeys.userEvents(userId));
      await invalidatePattern(`event:${eventId}:*`);
      await invalidatePattern(`invitation:event:${eventId}:*`);

      logger.info(`Event deleted: ${eventId} by user: ${userId}`);
    } catch (error) {
      logger.error('Delete event error:', error);
      throw error;
    }
  }

  // Publish/unpublish an event
  static async toggleEventPublish(userId: string, eventId: string): Promise<Event> {
    try {
      const existingEvent = await this.getEventById(userId, eventId);

      const [updatedEvent] = await db
        .update(event)
        .set({
          isPublished: !existingEvent.isPublished,
          updatedAt: new Date(),
        })
        .where(eq(event.id, eventId))
        .returning();

      // Clear caches
      await deleteCache(`event:${eventId}`);
      await deleteCache(cacheKeys.userEvents(userId));

      logger.info(`Event ${updatedEvent.isPublished ? 'published' : 'unpublished'}: ${eventId}`);
      return updatedEvent;
    } catch (error) {
      logger.error('Toggle event publish error:', error);
      throw error;
    }
  }

  // Get event statistics
  static async getEventStatistics(userId: string, eventId: string): Promise<any> {
    try {
      // Verify event ownership
      await this.getEventById(userId, eventId);

      const cacheKey = `event:${eventId}:stats`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      // Get invitation statistics
      const [invitationStats] = await db
        .select({
          totalInvitations: count(invitation.id),
        })
        .from(invitation)
        .where(eq(invitation.eventId, eventId));

      // Get analytics statistics
      const [viewStats] = await db
        .select({
          totalViews: count(analytics.id),
        })
        .from(analytics)
        .where(and(
          eq(analytics.eventId, eventId),
          eq(analytics.eventType, 'view')
        ));

      // Get RSVP statistics (this would require joining with guest table)
      // For now, return basic stats
      const statistics = {
        totalInvitations: invitationStats.totalInvitations || 0,
        totalViews: viewStats.totalViews || 0,
        // Additional stats would be added here
      };

      // Cache the result
      await setCache(cacheKey, statistics, 300); // 5 minutes cache

      return statistics;
    } catch (error) {
      logger.error('Get event statistics error:', error);
      throw error;
    }
  }

  // Duplicate an event
  static async duplicateEvent(userId: string, eventId: string, newTitle?: string): Promise<Event> {
    try {
      const originalEvent = await this.getEventById(userId, eventId);

      const duplicatedEvent = {
        ...originalEvent,
        id: uuidv4(),
        title: newTitle || `${originalEvent.title} (Copy)`,
        isPublished: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const [createdEvent] = await db
        .insert(event)
        .values(duplicatedEvent)
        .returning();

      // Clear user events cache
      await deleteCache(cacheKeys.userEvents(userId));

      logger.info(`Event duplicated: ${eventId} -> ${createdEvent.id} by user: ${userId}`);
      return createdEvent;
    } catch (error) {
      logger.error('Duplicate event error:', error);
      throw error;
    }
  }
}
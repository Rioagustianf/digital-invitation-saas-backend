import { db } from '../../db';
import { analytics, event, invitation, guest } from '../../db/schema';
import { eq, and, gte, lte, desc, count, sql } from 'drizzle-orm';
import { NewAnalytics } from '../../db/schema/invitation';
import { setCache, getCache, deleteCache, cacheKeys } from '../config/redis';
import { logger } from '../utils/logger';
import { NotFoundError } from '../middleware/errorHandler';
import { v4 as uuidv4 } from 'uuid';

export class AnalyticsService {
  // Track an analytics event
  static async trackEvent(trackData: any): Promise<any> {
    try {
      const { userId, eventId, eventType, eventData, invitationId, guestId } = trackData;

      // Verify event ownership
      const [eventData_check] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData_check) {
        throw new NotFoundError('Event not found or access denied');
      }

      const newAnalytics = {
        id: uuidv4(),
        eventId,
        invitationId,
        guestId,
        eventType,
        eventData: eventData || {},
        ipAddress: trackData.ipAddress,
        userAgent: trackData.userAgent,
        referer: trackData.referer,
        createdAt: new Date(),
      };

      const [createdEvent] = await db
        .insert(analytics)
        .values(newAnalytics)
        .returning();

      // Clear relevant caches
      await deleteCache(cacheKeys.analytics(eventId, 'overview'));
      await deleteCache(cacheKeys.analytics(eventId, 'timeline'));

      logger.info(`Analytics event tracked: ${eventType} for event: ${eventId}`);
      return createdEvent;
    } catch (error) {
      logger.error('Track analytics event error:', error);
      throw error;
    }
  }

  // Get event analytics
  static async getEventAnalytics(userId: string, analyticsData: any): Promise<any> {
    try {
      const { eventId, startDate, endDate, metrics } = analyticsData;

      // Verify event ownership
      const [eventData_check] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData_check) {
        throw new NotFoundError('Event not found or access denied');
      }

      const cacheKey = `analytics:${eventId}:${JSON.stringify(analyticsData)}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      let whereConditions = [eq(analytics.eventId, eventId)];

      if (startDate) {
        whereConditions.push(gte(analytics.createdAt, new Date(startDate)));
      }

      if (endDate) {
        whereConditions.push(lte(analytics.createdAt, new Date(endDate)));
      }

      const result: any = {};

      if (!metrics || metrics.includes('views')) {
        const [{ totalViews }] = await db
          .select({ totalViews: count() })
          .from(analytics)
          .where(and(...whereConditions, eq(analytics.eventType, 'view')));

        result.views = totalViews || 0;
      }

      if (!metrics || metrics.includes('rsvps')) {
        const [{ totalRsvps }] = await db
          .select({ totalRsvps: count() })
          .from(analytics)
          .where(and(...whereConditions, eq(analytics.eventType, 'rsvp')));

        result.rsvps = totalRsvps || 0;
      }

      if (!metrics || metrics.includes('shares')) {
        const [{ totalShares }] = await db
          .select({ totalShares: count() })
          .from(analytics)
          .where(and(...whereConditions, eq(analytics.eventType, 'share')));

        result.shares = totalShares || 0;
      }

      if (!metrics || metrics.includes('checkins')) {
        const [{ totalCheckins }] = await db
          .select({ totalCheckins: count() })
          .from(analytics)
          .where(and(...whereConditions, eq(analytics.eventType, 'checkin')));

        result.checkins = totalCheckins || 0;
      }

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get event analytics error:', error);
      throw error;
    }
  }

  // Get event overview
  static async getEventOverview(userId: string, eventId: string): Promise<any> {
    try {
      // Verify event ownership
      const [eventData_check] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData_check) {
        throw new NotFoundError('Event not found or access denied');
      }

      const cacheKey = cacheKeys.analytics(eventId, 'overview');

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      // Get total invitations
      const [{ totalInvitations }] = await db
        .select({ totalInvitations: count(invitation.id) })
        .from(invitation)
        .where(eq(invitation.eventId, eventId));

      // Get guest statistics
      const [
        totalGuests,
        attendingGuests,
        notAttendingGuests,
        maybeGuests,
        checkedInGuests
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
          .where(and(eq(invitation.eventId, eventId), eq(guest.checkedIn, true)))
      ]);

      // Get analytics counts
      const [
        totalViews,
        totalRsvps,
        totalShares
      ] = await Promise.all([
        db.select({ count: count() }).from(analytics)
          .where(and(eq(analytics.eventId, eventId), eq(analytics.eventType, 'view'))),

        db.select({ count: count() }).from(analytics)
          .where(and(eq(analytics.eventId, eventId), eq(analytics.eventType, 'rsvp'))),

        db.select({ count: count() }).from(analytics)
          .where(and(eq(analytics.eventId, eventId), eq(analytics.eventType, 'share')))
      ]);

      const overview = {
        invitations: {
          total: totalInvitations?.count || 0,
          sent: 0, // This would need to be calculated from invitations table
        },
        guests: {
          total: totalGuests[0].count,
          attending: attendingGuests[0].count,
          notAttending: notAttendingGuests[0].count,
          maybe: maybeGuests[0].count,
          checkedIn: checkedInGuests[0].count,
        },
        analytics: {
          totalViews: totalViews[0].count,
          totalRsvps: totalRsvps[0].count,
          totalShares: totalShares[0].count,
        },
        metrics: {
          rsvpRate: totalGuests[0].count > 0 ?
            ((attendingGuests[0].count + maybeGuests[0].count) / totalGuests[0].count) * 100 : 0,
          attendanceRate: attendingGuests[0].count > 0 ?
            (checkedInGuests[0].count / attendingGuests[0].count) * 100 : 0,
          viewRate: totalInvitations?.count && totalInvitations.count > 0 ?
            (totalViews[0].count / totalInvitations.count) : 0,
        }
      };

      // Cache the result
      await setCache(cacheKey, overview, 600); // 10 minutes cache

      return overview;
    } catch (error) {
      logger.error('Get event overview error:', error);
      throw error;
    }
  }

  // Get event timeline
  static async getEventTimeline(userId: string, timelineData: any): Promise<any> {
    try {
      const { eventId, period, startDate, endDate } = timelineData;

      // Verify event ownership
      const [eventData_check] = await db
        .select()
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData_check) {
        throw new NotFoundError('Event not found or access denied');
      }

      const cacheKey = `analytics:${eventId}:timeline:${JSON.stringify(timelineData)}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      let whereConditions = [eq(analytics.eventId, eventId)];

      if (startDate) {
        whereConditions.push(gte(analytics.createdAt, new Date(startDate)));
      }

      if (endDate) {
        whereConditions.push(lte(analytics.createdAt, new Date(endDate)));
      }

      // Get timeline data grouped by period
      let dateFormat: string;
      switch (period) {
        case 'hour':
          dateFormat = 'YYYY-MM-DD HH';
          break;
        case 'day':
          dateFormat = 'YYYY-MM-DD';
          break;
        case 'week':
          dateFormat = 'YYYY-"W"ww';
          break;
        case 'month':
          dateFormat = 'YYYY-MM';
          break;
        default:
          dateFormat = 'YYYY-MM-DD';
      }

      const timelineData_result = await db
        .select({
          period: sql`to_char(${analytics.createdAt}, ${dateFormat})`,
          eventType: analytics.eventType,
          count: count(),
        })
        .from(analytics)
        .where(and(...whereConditions))
        .groupBy(sql`to_char(${analytics.createdAt}, ${dateFormat})`, analytics.eventType)
        .orderBy(sql`to_char(${analytics.createdAt}, ${dateFormat})`);

      // Process the data into timeline format
      const timeline = timelineData_result.reduce((acc: any, item: any) => {
        const period = item.period;
        if (!acc[period]) {
          acc[period] = {
            date: period,
            views: 0,
            rsvps: 0,
            shares: 0,
            checkins: 0,
            total: 0,
          };
        }

        acc[period][item.eventType] = item.count;
        acc[period].total += item.count;

        return acc;
      }, {});

      const result = {
        timeline: Object.values(timeline),
        summary: {
          totalEvents: timelineData_result.reduce((sum: number, item: any) => sum + item.count, 0),
          period,
          startDate,
          endDate,
        },
      };

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get event timeline error:', error);
      throw error;
    }
  }

  // Get user overview
  static async getUserOverview(userId: string): Promise<any> {
    try {
      const cacheKey = `user:${userId}:analytics:overview`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      // Get user's events statistics
      const [
        totalEvents,
        publishedEvents,
        totalInvitations,
        totalViews
      ] = await Promise.all([
        db.select({ count: count() }).from(event).where(eq(event.userId, userId)),
        db.select({ count: count() }).from(event)
          .where(and(eq(event.userId, userId), eq(event.isPublished, true))),
        db.select({ count: count() }).from(invitation)
          .innerJoin(event, eq(invitation.eventId, event.id))
          .where(eq(event.userId, userId)),
        db.select({ count: count() }).from(analytics)
          .innerJoin(event, eq(analytics.eventId, event.id))
          .where(and(eq(event.userId, userId), eq(analytics.eventType, 'view')))
      ]);

      const overview = {
        events: {
          total: totalEvents[0].count,
          published: publishedEvents[0].count,
          draft: totalEvents[0].count - publishedEvents[0].count,
        },
        invitations: {
          total: totalInvitations[0].count,
        },
        analytics: {
          totalViews: totalViews[0].count,
        },
      };

      // Cache the result
      await setCache(cacheKey, overview, 600); // 10 minutes cache

      return overview;
    } catch (error) {
      logger.error('Get user overview error:', error);
      throw error;
    }
  }

  // Export event analytics
  static async exportEventAnalytics(userId: string, exportData: any): Promise<any> {
    try {
      const { eventId, format, startDate, endDate } = exportData;

      // Verify event ownership
      const [eventData_check] = await db
        .select({
          title: event.title,
          eventDate: event.eventDate,
        })
        .from(event)
        .where(and(eq(event.id, eventId), eq(event.userId, userId)))
        .limit(1);

      if (!eventData_check) {
        throw new NotFoundError('Event not found or access denied');
      }

      let whereConditions = [eq(analytics.eventId, eventId)];

      if (startDate) {
        whereConditions.push(gte(analytics.createdAt, new Date(startDate)));
      }

      if (endDate) {
        whereConditions.push(lte(analytics.createdAt, new Date(endDate)));
      }

      const analyticsData = await db
        .select({
          id: analytics.id,
          eventType: analytics.eventType,
          eventData: analytics.eventData,
          ipAddress: analytics.ipAddress,
          userAgent: analytics.userAgent,
          referer: analytics.referer,
          createdAt: analytics.createdAt,
        })
        .from(analytics)
        .where(and(...whereConditions))
        .orderBy(desc(analytics.createdAt));

      if (format === 'csv') {
        const csvData = this.convertToCSV(analyticsData);
        return {
          data: csvData,
          filename: `analytics-${eventId}-${new Date().toISOString().split('T')[0]}.csv`,
        };
      } else {
        return {
          data: {
            event: eventData_check,
            analytics: analyticsData,
            exportInfo: {
              startDate,
              endDate,
              totalRecords: analyticsData.length,
              exportedAt: new Date().toISOString(),
            },
          },
          filename: `analytics-${eventId}-${new Date().toISOString().split('T')[0]}.json`,
        };
      }
    } catch (error) {
      logger.error('Export event analytics error:', error);
      throw error;
    }
  }

  // Convert analytics data to CSV format
  private static convertToCSV(data: any[]): string {
    const headers = [
      'ID',
      'Event Type',
      'Event Data',
      'IP Address',
      'User Agent',
      'Referer',
      'Created At',
    ];

    const csvRows = [
      headers.join(','),
      ...data.map(row => [
        row.id,
        row.eventType,
        `"${JSON.stringify(row.eventData || {}).replace(/"/g, '""')}"`,
        row.ipAddress || '',
        `"${(row.userAgent || '').replace(/"/g, '""')}"`,
        row.referer || '',
        row.createdAt.toISOString(),
      ].join(',')),
    ];

    return csvRows.join('\n');
  }
}
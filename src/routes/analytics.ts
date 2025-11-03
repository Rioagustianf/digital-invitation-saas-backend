import { Router } from 'express';
import { body, query, param } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import { validateSupabaseToken, AuthenticatedRequest } from '../middleware/auth';
import { AnalyticsService } from '../services/analyticsService';
import { logger } from '../utils/logger';

const router = Router();

// Apply authentication middleware to all routes
router.use(validateSupabaseToken);

// GET /api/analytics/event/:eventId - Get event analytics
router.get(
  '/event/:eventId',
  [
    param('eventId').isUUID().withMessage('Invalid event ID'),
    query('startDate').optional().isISO8601().withMessage('Invalid start date format'),
    query('endDate').optional().isISO8601().withMessage('Invalid end date format'),
    query('metrics').optional().custom((value) => {
      if (typeof value === 'string') {
        const validMetrics = ['views', 'rsvps', 'shares', 'checkins'];
        const metrics = value.split(',');
        return metrics.every(metric => validMetrics.includes(metric.trim()));
      }
      return true;
    }).withMessage('Invalid metrics'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const analyticsData = {
      eventId: req.params.eventId,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
      metrics: req.query.metrics ? (req.query.metrics as string).split(',') : undefined,
    };

    const analytics = await AnalyticsService.getEventAnalytics(req.user!.id, analyticsData);

    res.json({
      success: true,
      data: analytics,
    });
  })
);

// GET /api/analytics/event/:eventId/overview - Get event analytics overview
router.get(
  '/event/:eventId/overview',
  [
    param('eventId').isUUID().withMessage('Invalid event ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const overview = await AnalyticsService.getEventOverview(req.user!.id, req.params.eventId);

    res.json({
      success: true,
      data: overview,
    });
  })
);

// GET /api/analytics/event/:eventId/timeline - Get event analytics timeline
router.get(
  '/event/:eventId/timeline',
  [
    param('eventId').isUUID().withMessage('Invalid event ID'),
    query('period').optional().isIn(['hour', 'day', 'week', 'month']).withMessage('Invalid period'),
    query('startDate').optional().isISO8601().withMessage('Invalid start date format'),
    query('endDate').optional().isISO8601().withMessage('Invalid end date format'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const timelineData = {
      eventId: req.params.eventId,
      period: req.query.period as string || 'day',
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    };

    const timeline = await AnalyticsService.getEventTimeline(req.user!.id, timelineData);

    res.json({
      success: true,
      data: timeline,
    });
  })
);

// GET /api/analytics/user/overview - Get user's overall analytics
router.get(
  '/user/overview',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const overview = await AnalyticsService.getUserOverview(req.user!.id);

    res.json({
      success: true,
      data: overview,
    });
  })
);

// POST /api/analytics/track - Track custom analytics event
router.post(
  '/track',
  [
    body('eventId').isUUID().withMessage('Invalid event ID'),
    body('eventType').isIn(['view', 'rsvp', 'share', 'checkin', 'custom']).withMessage('Invalid event type'),
    body('eventData').optional().isObject().withMessage('Event data must be an object'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trackData = {
      ...req.body,
      userId: req.user!.id,
    };

    const result = await AnalyticsService.trackEvent(trackData);

    res.status(201).json({
      success: true,
      data: result,
      message: 'Event tracked successfully',
    });
  })
);

// GET /api/analytics/export/event/:eventId - Export event analytics
router.get(
  '/export/event/:eventId',
  [
    param('eventId').isUUID().withMessage('Invalid event ID'),
    query('format').optional().isIn(['json', 'csv']).withMessage('Invalid format'),
    query('startDate').optional().isISO8601().withMessage('Invalid start date format'),
    query('endDate').optional().isISO8601().withMessage('Invalid end date format'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const exportData = {
      eventId: req.params.eventId,
      format: req.query.format as string || 'json',
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    };

    const result = await AnalyticsService.exportEventAnalytics(req.user!.id, exportData);

    if (exportData.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="analytics-${req.params.eventId}.csv"`);
      res.send(result.data);
    } else {
      res.json({
        success: true,
        data: result.data,
        filename: result.filename,
      });
    }
  })
);

export default router;
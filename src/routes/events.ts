import { Router } from 'express';
import { body, query, param } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import { validateSupabaseToken, AuthenticatedRequest } from '../middleware/auth';
import { EventService } from '../services/eventService';
import { logger } from '../utils/logger';

const router = Router();

// Apply authentication middleware to all routes
router.use(validateSupabaseToken);

// GET /api/events - Get user's events with pagination and filtering
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sortBy').optional().isIn(['title', 'eventDate', 'createdAt', 'updatedAt']),
    query('sortOrder').optional().isIn(['asc', 'desc']),
    query('status').optional().isIn(['draft', 'published', 'archived']),
    query('eventType').optional().isString(),
    query('dateFrom').optional().isISO8601(),
    query('dateTo').optional().isISO8601(),
    query('search').optional().isString().isLength({ max: 100 }),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const filters = {
      status: req.query.status as string,
      eventType: req.query.eventType as string,
      dateFrom: req.query.dateFrom as string,
      dateTo: req.query.dateTo as string,
      search: req.query.search as string,
    };

    const pagination = {
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 20,
      sortBy: req.query.sortBy as string,
      sortOrder: req.query.sortOrder as string,
    };

    const result = await EventService.getUserEvents(req.user!.id, filters, pagination);

    res.json({
      success: true,
      data: result,
    });
  })
);

// GET /api/events/:id - Get a specific event
router.get(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid event ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const event = await EventService.getEventById(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: event,
    });
  })
);

// POST /api/events - Create a new event
router.post(
  '/',
  [
    body('title').trim().isLength({ min: 1, max: 200 }).withMessage('Title must be 1-200 characters'),
    body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description too long'),
    body('eventType').isIn(['wedding', 'birthday', 'corporate', 'party', 'meeting', 'other']).withMessage('Invalid event type'),
    body('eventDate').isISO8601().withMessage('Invalid date format'),
    body('eventTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
    body('timezone').notEmpty().withMessage('Timezone is required'),
    body('venue').optional().trim().isLength({ max: 500 }).withMessage('Venue name too long'),
    body('venueAddress').optional().trim().isLength({ max: 1000 }).withMessage('Address too long'),
    body('venueLat').optional().isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('venueLng').optional().isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
    body('coverImageUrl').optional().isURL().withMessage('Invalid image URL'),
    body('theme').optional().trim().isLength({ max: 100 }).withMessage('Theme name too long'),
    body('maxGuests').optional().isInt({ min: 1 }).withMessage('Max guests must be a positive integer'),
    body('rsvpDeadline').optional().isISO8601().withMessage('Invalid deadline date format'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const eventData = {
      ...req.body,
      eventDate: new Date(req.body.eventDate),
      rsvpDeadline: req.body.rsvpDeadline ? new Date(req.body.rsvpDeadline) : undefined,
    };

    const newEvent = await EventService.createEvent(req.user!.id, eventData);

    res.status(201).json({
      success: true,
      data: newEvent,
      message: 'Event created successfully',
    });
  })
);

// PUT /api/events/:id - Update an event
router.put(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid event ID'),
    body('title').optional().trim().isLength({ min: 1, max: 200 }).withMessage('Title must be 1-200 characters'),
    body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description too long'),
    body('eventType').optional().isIn(['wedding', 'birthday', 'corporate', 'party', 'meeting', 'other']).withMessage('Invalid event type'),
    body('eventDate').optional().isISO8601().withMessage('Invalid date format'),
    body('eventTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
    body('timezone').optional().notEmpty().withMessage('Timezone is required'),
    body('venue').optional().trim().isLength({ max: 500 }).withMessage('Venue name too long'),
    body('venueAddress').optional().trim().isLength({ max: 1000 }).withMessage('Address too long'),
    body('venueLat').optional().isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('venueLng').optional().isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
    body('coverImageUrl').optional().isURL().withMessage('Invalid image URL'),
    body('theme').optional().trim().isLength({ max: 100 }).withMessage('Theme name too long'),
    body('maxGuests').optional().isInt({ min: 1 }).withMessage('Max guests must be a positive integer'),
    body('rsvpDeadline').optional().isISO8601().withMessage('Invalid deadline date format'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updateData = {
      ...req.body,
      eventDate: req.body.eventDate ? new Date(req.body.eventDate) : undefined,
      rsvpDeadline: req.body.rsvpDeadline ? new Date(req.body.rsvpDeadline) : undefined,
    };

    const updatedEvent = await EventService.updateEvent(req.user!.id, req.params.id, updateData);

    res.json({
      success: true,
      data: updatedEvent,
      message: 'Event updated successfully',
    });
  })
);

// DELETE /api/events/:id - Delete an event
router.delete(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid event ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await EventService.deleteEvent(req.user!.id, req.params.id);

    res.json({
      success: true,
      message: 'Event deleted successfully',
    });
  })
);

// POST /api/events/:id/publish - Publish/unpublish an event
router.post(
  '/:id/publish',
  [
    param('id').isUUID().withMessage('Invalid event ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updatedEvent = await EventService.toggleEventPublish(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: updatedEvent,
      message: `Event ${updatedEvent.isPublished ? 'published' : 'unpublished'} successfully`,
    });
  })
);

// GET /api/events/:id/statistics - Get event statistics
router.get(
  '/:id/statistics',
  [
    param('id').isUUID().withMessage('Invalid event ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const statistics = await EventService.getEventStatistics(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: statistics,
    });
  })
);

// POST /api/events/:id/duplicate - Duplicate an event
router.post(
  '/:id/duplicate',
  [
    param('id').isUUID().withMessage('Invalid event ID'),
    body('newTitle').optional().trim().isLength({ min: 1, max: 200 }).withMessage('New title must be 1-200 characters'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const duplicatedEvent = await EventService.duplicateEvent(
      req.user!.id,
      req.params.id,
      req.body.newTitle
    );

    res.status(201).json({
      success: true,
      data: duplicatedEvent,
      message: 'Event duplicated successfully',
    });
  })
);

export default router;
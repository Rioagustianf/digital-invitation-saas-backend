import { Router } from 'express';
import { body, query, param } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import { validateSupabaseToken, AuthenticatedRequest, optionalAuth } from '../middleware/auth';
import { GuestService } from '../services/guestService';
import { logger } from '../utils/logger';

const router = Router();

// Public endpoint for RSVP (no auth required)
router.post('/public/:publicUrl/rsvp/:guestId', optionalAuth, [
  param('publicUrl').isString().withMessage('Invalid public URL'),
  param('guestId').isUUID().withMessage('Invalid guest ID'),
  body('status').isIn(['attending', 'not_attending', 'maybe']).withMessage('Invalid RSVP status'),
  body('dietaryRestrictions').optional().trim().isLength({ max: 500 }).withMessage('Dietary restrictions too long'),
  body('specialRequests').optional().trim().isLength({ max: 1000 }).withMessage('Special requests too long'),
  body('plusOne').optional().isBoolean().withMessage('Plus one must be a boolean'),
  body('plusOneName').optional().trim().isLength({ max: 200 }).withMessage('Plus one name too long'),
  body('plusOneRsvpStatus').optional().isIn(['attending', 'not_attending', 'maybe']).withMessage('Invalid plus one RSVP status'),
], asyncHandler(async (req: AuthenticatedRequest, res) => {
  const rsvpData = {
    status: req.body.status,
    dietaryRestrictions: req.body.dietaryRestrictions,
    specialRequests: req.body.specialRequests,
    plusOne: req.body.plusOne,
    plusOneName: req.body.plusOneName,
    plusOneRsvpStatus: req.body.plusOneRsvpStatus,
  };

  const updatedGuest = await GuestService.rsvpGuest(
    req.params.publicUrl,
    req.params.guestId,
    rsvpData
  );

  res.json({
    success: true,
    data: updatedGuest,
    message: 'RSVP submitted successfully',
  });
}));

// Apply authentication middleware to remaining routes
router.use(validateSupabaseToken);

// GET /api/guests - Get guests for an invitation with pagination and filtering
router.get(
  '/',
  [
    query('invitationId').isUUID().withMessage('Invalid invitation ID'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sortBy').optional().isIn(['name', 'createdAt', 'rsvpStatus']),
    query('sortOrder').optional().isIn(['asc', 'desc']),
    query('rsvpStatus').optional().isIn(['pending', 'attending', 'not_attending', 'maybe']),
    query('search').optional().isString().isLength({ max: 100 }),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const filters = {
      invitationId: req.query.invitationId as string,
      rsvpStatus: req.query.rsvpStatus as string,
      search: req.query.search as string,
      sortBy: req.query.sortBy as string,
      sortOrder: req.query.sortOrder as string,
    };

    const pagination = {
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 20,
    };

    const result = await GuestService.getInvitationGuests(
      req.user!.id,
      filters.invitationId,
      filters,
      pagination
    );

    res.json({
      success: true,
      data: result,
    });
  })
);

// GET /api/guests/:id - Get a specific guest
router.get(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid guest ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const guest = await GuestService.getGuestById(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: guest,
    });
  })
);

// POST /api/guests - Create a new guest
router.post(
  '/',
  [
    body('invitationId').isUUID().withMessage('Invalid invitation ID'),
    body('name').trim().isLength({ min: 1, max: 200 }).withMessage('Guest name must be 1-200 characters'),
    body('email').optional().isEmail().withMessage('Invalid email address'),
    body('phone').optional().matches(/^[+]?[\d\s\-()]+$/).withMessage('Invalid phone number'),
    body('isPrimaryGuest').optional().isBoolean().withMessage('Is primary guest must be a boolean'),
    body('dietaryRestrictions').optional().trim().isLength({ max: 500 }).withMessage('Dietary restrictions too long'),
    body('specialRequests').optional().trim().isLength({ max: 1000 }).withMessage('Special requests too long'),
    body('plusOne').optional().isBoolean().withMessage('Plus one must be a boolean'),
    body('plusOneName').optional().trim().isLength({ max: 200 }).withMessage('Plus one name too long'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const guestData = {
      ...req.body,
    };

    const newGuest = await GuestService.createGuest(req.user!.id, guestData);

    res.status(201).json({
      success: true,
      data: newGuest,
      message: 'Guest created successfully',
    });
  })
);

// PUT /api/guests/:id - Update a guest
router.put(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid guest ID'),
    body('rsvpStatus').isIn(['pending', 'attending', 'not_attending', 'maybe']).withMessage('Invalid RSVP status'),
    body('dietaryRestrictions').optional().trim().isLength({ max: 500 }).withMessage('Dietary restrictions too long'),
    body('specialRequests').optional().trim().isLength({ max: 1000 }).withMessage('Special requests too long'),
    body('plusOne').optional().isBoolean().withMessage('Plus one must be a boolean'),
    body('plusOneName').optional().trim().isLength({ max: 200 }).withMessage('Plus one name too long'),
    body('plusOneRsvpStatus').optional().isIn(['attending', 'not_attending', 'maybe']).withMessage('Invalid plus one RSVP status'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updatedGuest = await GuestService.updateGuest(
      req.user!.id,
      req.params.id,
      req.body
    );

    res.json({
      success: true,
      data: updatedGuest,
      message: 'Guest updated successfully',
    });
  })
);

// DELETE /api/guests/:id - Delete a guest
router.delete(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid guest ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await GuestService.deleteGuest(req.user!.id, req.params.id);

    res.json({
      success: true,
      message: 'Guest deleted successfully',
    });
  })
);

// POST /api/guests/:id/checkin - Check in guest at event
router.post(
  '/:id/checkin',
  [
    param('id').isUUID().withMessage('Invalid guest ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const checkedInGuest = await GuestService.checkInGuest(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: checkedInGuest,
      message: 'Guest checked in successfully',
    });
  })
);

// POST /api/guests/bulk-rsvp - Bulk RSVP for guests
router.post(
  '/bulk-rsvp',
  [
    body('guestIds').isArray({ min: 1 }).withMessage('Guest IDs array is required'),
    body('guestIds.*').isUUID().withMessage('Invalid guest ID'),
    body('status').isIn(['attending', 'not_attending', 'maybe']).withMessage('Invalid RSVP status'),
    body('dietaryRestrictions').optional().trim().isLength({ max: 500 }).withMessage('Dietary restrictions too long'),
    body('specialRequests').optional().trim().isLength({ max: 1000 }).withMessage('Special requests too long'),
    body('plusOne').optional().isBoolean().withMessage('Plus one must be a boolean'),
    body('plusOneName').optional().trim().isLength({ max: 200 }).withMessage('Plus one name too long'),
    body('plusOneRsvpStatus').optional().isIn(['attending', 'not_attending', 'maybe']).withMessage('Invalid plus one RSVP status'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { guestIds, ...rsvpData } = req.body;

    const updatedGuests = await GuestService.bulkRsvpGuests(req.user!.id, guestIds, rsvpData);

    res.json({
      success: true,
      data: updatedGuests,
      message: `${updatedGuests.length} guests RSVP updated successfully`,
    });
  })
);

// GET /api/guests/event/:eventId/statistics - Get guest statistics for an event
router.get(
  '/event/:eventId/statistics',
  [
    param('eventId').isUUID().withMessage('Invalid event ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const statistics = await GuestService.getEventGuestStatistics(req.user!.id, req.params.eventId);

    res.json({
      success: true,
      data: statistics,
    });
  })
);

// GET /api/guests/invitation/:invitationId - Get all guests for an invitation (simplified endpoint)
router.get(
  '/invitation/:invitationId',
  [
    param('invitationId').isUUID().withMessage('Invalid invitation ID'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const pagination = {
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 50,
    };

    const result = await GuestService.getInvitationGuests(
      req.user!.id,
      req.params.invitationId,
      {},
      pagination
    );

    res.json({
      success: true,
      data: result,
    });
  })
);

export default router;
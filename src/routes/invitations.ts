import { Router } from 'express';
import { body, query, param } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import { validateSupabaseToken, AuthenticatedRequest, optionalAuth } from '../middleware/auth';
import { InvitationService } from '../services/invitationService';
import { logger } from '../utils/logger';

const router = Router();

// Public endpoint for accessing invitations (no auth required)
router.get('/public/:publicUrl', optionalAuth, asyncHandler(async (req: AuthenticatedRequest, res) => {
  const invitation = await InvitationService.getPublicInvitation(req.params.publicUrl);

  res.json({
    success: true,
    data: invitation,
  });
}));

// Apply authentication middleware to remaining routes
router.use(validateSupabaseToken);

// GET /api/invitations - Get invitations for an event with pagination and filtering
router.get(
  '/',
  [
    query('eventId').isUUID().withMessage('Invalid event ID'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sortBy').optional().isIn(['recipientName', 'createdAt', 'sentAt']),
    query('sortOrder').optional().isIn(['asc', 'desc']),
    query('status').optional().isIn(['pending', 'sent', 'delivered']),
    query('search').optional().isString().isLength({ max: 100 }),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const filters = {
      eventId: req.query.eventId as string,
      status: req.query.status as string,
      search: req.query.search as string,
    };

    const pagination = {
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 20,
      sortBy: req.query.sortBy as string,
      sortOrder: req.query.sortOrder as string,
    };

    const result = await InvitationService.getEventInvitations(
      req.user!.id,
      filters.eventId,
      filters,
      pagination
    );

    res.json({
      success: true,
      data: result,
    });
  })
);

// GET /api/invitations/:id - Get a specific invitation
router.get(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid invitation ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const invitation = await InvitationService.getInvitationById(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: invitation,
    });
  })
);

// POST /api/invitations - Create a new invitation
router.post(
  '/',
  [
    body('eventId').isUUID().withMessage('Invalid event ID'),
    body('recipientName').trim().isLength({ min: 1, max: 200 }).withMessage('Recipient name must be 1-200 characters'),
    body('recipientEmail').optional().isEmail().withMessage('Invalid email address'),
    body('recipientPhone').optional().matches(/^[+]?[\d\s\-()]+$/).withMessage('Invalid phone number'),
    body('personalMessage').optional().trim().isLength({ max: 1000 }).withMessage('Message too long'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const invitationData = {
      ...req.body,
    };

    const newInvitation = await InvitationService.createInvitation(req.user!.id, invitationData);

    res.status(201).json({
      success: true,
      data: newInvitation,
      message: 'Invitation created successfully',
    });
  })
);

// PUT /api/invitations/:id - Update an invitation
router.put(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid invitation ID'),
    body('recipientName').optional().trim().isLength({ min: 1, max: 200 }).withMessage('Recipient name must be 1-200 characters'),
    body('recipientEmail').optional().isEmail().withMessage('Invalid email address'),
    body('recipientPhone').optional().matches(/^[+]?[\d\s\-()]+$/).withMessage('Invalid phone number'),
    body('personalMessage').optional().trim().isLength({ max: 1000 }).withMessage('Message too long'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updatedInvitation = await InvitationService.updateInvitation(
      req.user!.id,
      req.params.id,
      req.body
    );

    res.json({
      success: true,
      data: updatedInvitation,
      message: 'Invitation updated successfully',
    });
  })
);

// DELETE /api/invitations/:id - Delete an invitation
router.delete(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid invitation ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await InvitationService.deleteInvitation(req.user!.id, req.params.id);

    res.json({
      success: true,
      message: 'Invitation deleted successfully',
    });
  })
);

// POST /api/invitations/:id/send - Mark invitation as sent
router.post(
  '/:id/send',
  [
    param('id').isUUID().withMessage('Invalid invitation ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updatedInvitation = await InvitationService.markAsSent(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: updatedInvitation,
      message: 'Invitation marked as sent',
    });
  })
);

// POST /api/invitations/bulk - Bulk create invitations
router.post(
  '/bulk',
  [
    body('eventId').isUUID().withMessage('Invalid event ID'),
    body('invitations').isArray({ min: 1 }).withMessage('Invitations array is required'),
    body('invitations.*.recipientName').trim().isLength({ min: 1, max: 200 }).withMessage('Recipient name must be 1-200 characters'),
    body('invitations.*.recipientEmail').optional().isEmail().withMessage('Invalid email address'),
    body('invitations.*.recipientPhone').optional().matches(/^[+]?[\d\s\-()]+$/).withMessage('Invalid phone number'),
    body('invitations.*.personalMessage').optional().trim().isLength({ max: 1000 }).withMessage('Message too long'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { eventId, invitations } = req.body;

    const invitationsData = invitations.map((invitation: any) => ({
      ...invitation,
      eventId,
    }));

    const createdInvitations = await InvitationService.bulkCreateInvitations(
      req.user!.id,
      eventId,
      invitationsData
    );

    res.status(201).json({
      success: true,
      data: createdInvitations,
      message: `${createdInvitations.length} invitations created successfully`,
    });
  })
);

// GET /api/invitations/:id/qr - Generate QR code for invitation
router.get(
  '/:id/qr',
  [
    param('id').isUUID().withMessage('Invalid invitation ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const invitation = await InvitationService.getInvitationById(req.user!.id, req.params.id);
    const baseUrl = `${req.protocol}://${req.get('host')}`;

    const qrCodeDataUrl = await InvitationService.generateQRCodeImage(
      invitation.publicUrl,
      baseUrl
    );

    res.json({
      success: true,
      data: {
        qrCode: qrCodeDataUrl,
        publicUrl: invitation.publicUrl,
        fullUrl: `${baseUrl}/invite/${invitation.publicUrl}`,
      },
    });
  })
);

// GET /api/invitations/event/:eventId - Get all invitations for an event (simplified endpoint)
router.get(
  '/event/:eventId',
  [
    param('eventId').isUUID().withMessage('Invalid event ID'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const pagination = {
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 50,
    };

    const result = await InvitationService.getEventInvitations(
      req.user!.id,
      req.params.eventId,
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
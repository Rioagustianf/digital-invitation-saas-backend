import { Router } from 'express';
import { body, query, param } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import { validateSupabaseToken, AuthenticatedRequest } from '../middleware/auth';
import { PaymentService } from '../services/paymentService';
import { logger } from '../utils/logger';

const router = Router();

// Apply authentication middleware to all routes
router.use(validateSupabaseToken);

// GET /api/payments/packages - Get all active payment packages
router.get(
  '/packages',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const packages = await PaymentService.getPaymentPackages();

    res.json({
      success: true,
      data: packages,
    });
  })
);

// GET /api/payments - Get user's payments
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const result = await PaymentService.getUserPayments(req.user!.id, page, limit);

    res.json({
      success: true,
      data: result,
    });
  })
);

// GET /api/payments/:id - Get a specific payment
router.get(
  '/:id',
  [
    param('id').isUUID().withMessage('Invalid payment ID'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const payment = await PaymentService.getPaymentById(req.user!.id, req.params.id);

    res.json({
      success: true,
      data: payment,
    });
  })
);

// POST /api/payments - Create a new payment
router.post(
  '/',
  [
    body('packageId').isUUID().withMessage('Invalid package ID'),
    body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
    body('currency').optional().isLength({ min: 3, max: 3 }).withMessage('Currency must be 3 characters'),
    body('paymentMethod').optional().isIn(['virtual_account', 'ewallet', 'credit_card', 'bank_transfer']).withMessage('Invalid payment method'),
    body('successRedirectUrl').optional().isURL().withMessage('Invalid success URL'),
    body('failureRedirectUrl').optional().isURL().withMessage('Invalid failure URL'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const paymentData = {
      ...req.body,
      amount: parseFloat(req.body.amount.toString()),
    };

    const result = await PaymentService.createPayment(req.user!.id, paymentData);

    res.status(201).json({
      success: true,
      data: result,
      message: 'Payment created successfully',
    });
  })
);

// GET /api/payments/subscription - Get user's subscription
router.get(
  '/subscription',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const subscription = await PaymentService.getUserSubscription(req.user!.id);

    res.json({
      success: true,
      data: subscription,
    });
  })
);

// POST /api/payments/subscription/cancel - Cancel user's subscription
router.post(
  '/subscription/cancel',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const subscription = await PaymentService.cancelSubscription(req.user!.id);

    res.json({
      success: true,
      data: subscription,
      message: 'Subscription cancelled successfully',
    });
  })
);

// POST /api/payments/packages - Create payment package (admin only)
router.post(
  '/packages',
  [
    body('name').trim().isLength({ min: 1, max: 100 }).withMessage('Package name must be 1-100 characters'),
    body('description').optional().trim().isLength({ max: 1000 }).withMessage('Description too long'),
    body('price').isFloat({ min: 0 }).withMessage('Price must be non-negative'),
    body('currency').optional().isLength({ min: 3, max: 3 }).withMessage('Currency must be 3 characters'),
    body('maxEvents').optional().isInt({ min: 0 }).withMessage('Max events must be non-negative integer'),
    body('maxInvitationsPerEvent').optional().isInt({ min: 1 }).withMessage('Max invitations per event must be positive'),
    body('features').isArray({ min: 1 }).withMessage('Features must be a non-empty array'),
    body('features.*').isString().withMessage('Features must be strings'),
    body('isActive').optional().isBoolean().withMessage('Is active must be a boolean'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    // TODO: Add admin check here
    const packageData = {
      ...req.body,
      price: parseFloat(req.body.price.toString()),
    };

    const newPackage = await PaymentService.createPaymentPackage(packageData);

    res.status(201).json({
      success: true,
      data: newPackage,
      message: 'Payment package created successfully',
    });
  })
);

export default router;
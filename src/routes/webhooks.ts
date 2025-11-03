import { Router } from 'express';
import { body, header } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler';
import { PaymentService } from '../services/paymentService';
import { initXendit } from '../config/xendit';
import { logger } from '../utils/logger';

const router = Router();

// Initialize Xendit
initXendit();

// POST /api/webhooks/xendit - Xendit payment webhook
router.post(
  '/xendit',
  [
    header('x-callback-token').notEmpty().withMessage('Callback token required'),
  ],
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-callback-token'] as string;
    const payload = req.body;

    logger.info('Received Xendit webhook', {
      event: payload.event,
      invoiceId: payload.data?.id,
      timestamp: new Date().toISOString(),
    });

    try {
      // Process the webhook
      await PaymentService.processWebhook(payload, signature);

      res.status(200).json({
        success: true,
        message: 'Webhook processed successfully',
      });
    } catch (error) {
      logger.error('Webhook processing failed:', error);

      // Still return 200 to acknowledge receipt, even if processing failed
      // Xendit will retry if we don't return 200
      res.status(200).json({
        success: false,
        message: 'Webhook processing failed',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  })
);

// GET /api/webhooks/health - Webhook health check
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'webhooks',
    timestamp: new Date().toISOString(),
  });
});

export default router;
import { db } from '../../db';
import { payment, subscription, paymentPackage, user } from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { NewPayment, Payment, NewSubscription, Subscription } from '../../db/schema/invitation';
import { validateInput, createPaymentSchema, paymentPackageSchema } from '../utils/validation';
import { setCache, getCache, deleteCache, cacheKeys, invalidatePattern } from '../config/redis';
import { createInvoice, getInvoice, verifyWebhookSignature } from '../config/xendit';
import { logger } from '../utils/logger';
import { NotFoundError, ConflictError, ServiceUnavailableError } from '../middleware/errorHandler';
import { v4 as uuidv4 } from 'uuid';
import { initSupabase, getSupabaseAdmin } from '../config/supabase';

export class PaymentService {
  // Create a payment package
  static async createPaymentPackage(packageData: any): Promise<any> {
    try {
      const validatedData = validateInput(paymentPackageSchema)(packageData);

      const newPackage = {
        ...validatedData,
        id: uuidv4(),
      };

      const [createdPackage] = await db
        .insert(paymentPackage)
        .values(newPackage)
        .returning();

      // Clear payment packages cache
      await invalidatePattern('payment-packages:*');

      logger.info(`Payment package created: ${createdPackage.id}`);
      return createdPackage;
    } catch (error) {
      logger.error('Create payment package error:', error);
      throw error;
    }
  }

  // Get all active payment packages
  static async getPaymentPackages(): Promise<any[]> {
    try {
      const cacheKey = 'payment-packages:active';

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      const packages = await db
        .select()
        .from(paymentPackage)
        .where(eq(paymentPackage.isActive, true))
        .orderBy(paymentPackage.price);

      // Cache the result
      await setCache(cacheKey, packages, 1800); // 30 minutes cache

      return packages;
    } catch (error) {
      logger.error('Get payment packages error:', error);
      throw error;
    }
  }

  // Create a payment invoice
  static async createPayment(userId: string, paymentData: NewPayment): Promise<any> {
    try {
      const validatedData = validateInput(createPaymentSchema)(paymentData);

      // Verify user exists
      const [userData] = await db
        .select()
        .from(user)
        .where(eq(user.id, userId))
        .limit(1);

      if (!userData) {
        throw new NotFoundError('User not found');
      }

      // Get payment package details
      const [packageData] = await db
        .select()
        .from(paymentPackage)
        .where(eq(paymentPackage.id, validatedData.packageId))
        .limit(1);

      if (!packageData) {
        throw new NotFoundError('Payment package not found');
      }

      // Create external ID for Xendit
      const externalId = `INV-${userId}-${Date.now()}`;

      // Create Xendit invoice
      const xenditInvoice = await createInvoice({
        externalId,
        amount: parseFloat(validatedData.amount.toString()),
        description: `Payment for ${packageData.name} package`,
        payerEmail: userData.email,
        customer: {
          given_names: userData.name || userData.email?.split('@')[0] || 'User',
          email: userData.email || '',
        },
        items: [{
          name: packageData.name,
          quantity: 1,
          price: parseFloat(validatedData.amount.toString()),
          category: 'digital_invitation',
        }],
        successRedirectUrl: validatedData.successRedirectUrl,
        failureRedirectUrl: validatedData.failureRedirectUrl,
        paymentMethods: validatedData.paymentMethod ? [validatedData.paymentMethod] : undefined,
      });

      // Create payment record in database
      const newPayment = {
        userId,
        packageId: validatedData.packageId,
        xenditInvoiceId: xenditInvoice.id,
        amount: validatedData.amount,
        currency: validatedData.currency || 'IDR',
        status: 'pending',
        paymentMethod: validatedData.paymentMethod,
        xenditResponse: xenditInvoice,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const [createdPayment] = await db
        .insert(payment)
        .values(newPayment)
        .returning();

      // Clear user payments cache
      await deleteCache(cacheKeys.userPayments(userId));

      logger.info(`Payment created: ${createdPayment.id} with Xendit invoice: ${xenditInvoice.id}`);
      return {
        payment: createdPayment,
        invoice: xenditInvoice,
      };
    } catch (error) {
      logger.error('Create payment error:', error);
      throw error;
    }
  }

  // Get user's payments
  static async getUserPayments(userId: string, page: number = 1, limit: number = 20): Promise<any> {
    try {
      const cacheKey = `user:${userId}:payments:page:${page}:limit:${limit}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      const offset = (page - 1) * limit;

      const payments = await db
        .select({
          ...payment,
          packageName: paymentPackage.name,
          packageDescription: paymentPackage.description,
        })
        .from(payment)
        .leftJoin(paymentPackage, eq(payment.packageId, paymentPackage.id))
        .where(eq(payment.userId, userId))
        .orderBy(desc(payment.createdAt))
        .limit(limit)
        .offset(offset);

      // Get total count
      const [{ total }] = await db
        .select({ total: { count: payment.id } })
        .from(payment)
        .where(eq(payment.userId, userId));

      const result = {
        payments,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get user payments error:', error);
      throw error;
    }
  }

  // Get payment by ID
  static async getPaymentById(userId: string, paymentId: string): Promise<any> {
    try {
      const cacheKey = `payment:${paymentId}`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached && cached.userId === userId) {
        return cached;
      }

      const [paymentData] = await db
        .select({
          ...payment,
          packageName: paymentPackage.name,
          packageDescription: paymentPackage.description,
        })
        .from(payment)
        .leftJoin(paymentPackage, eq(payment.packageId, paymentPackage.id))
        .where(and(eq(payment.id, paymentId), eq(payment.userId, userId)))
        .limit(1);

      if (!paymentData) {
        throw new NotFoundError('Payment not found');
      }

      // Cache the result
      await setCache(cacheKey, paymentData, 600); // 10 minutes cache

      return paymentData;
    } catch (error) {
      logger.error('Get payment by ID error:', error);
      throw error;
    }
  }

  // Process Xendit webhook
  static async processWebhook(payload: any, signature: string): Promise<void> {
    try {
      // Verify webhook signature
      const requestBody = JSON.stringify(payload);
      if (!verifyWebhookSignature(signature, requestBody)) {
        logger.error('Invalid webhook signature');
        throw new Error('Invalid webhook signature');
      }

      const { event, data } = payload;

      logger.info(`Processing Xendit webhook: ${event}`, { invoiceId: data.id });

      switch (event) {
        case 'invoice.paid':
          await this.handleInvoicePaid(data);
          break;
        case 'invoice.expired':
          await this.handleInvoiceExpired(data);
          break;
        case 'invoice.cancelled':
          await this.handleInvoiceCancelled(data);
          break;
        case 'invoice.failed':
          await this.handleInvoiceFailed(data);
          break;
        default:
          logger.info(`Unhandled webhook event: ${event}`);
      }
    } catch (error) {
      logger.error('Process webhook error:', error);
      throw error;
    }
  }

  // Handle invoice paid webhook
  private static async handleInvoicePaid(invoiceData: any): Promise<void> {
    try {
      const invoiceId = invoiceData.id;
      const externalId = invoiceData.external_id;

      // Find payment record
      const [paymentData] = await db
        .select()
        .from(payment)
        .where(eq(payment.xenditInvoiceId, invoiceId))
        .limit(1);

      if (!paymentData) {
        logger.error(`Payment not found for invoice: ${invoiceId}`);
        return;
      }

      // Update payment status
      const [updatedPayment] = await db
        .update(payment)
        .set({
          status: 'paid',
          paymentMethod: invoiceData.payment_method,
          paymentChannel: invoiceData.payment_channel,
          paidAt: new Date(invoiceData.paid_at),
          xenditResponse: invoiceData,
          updatedAt: new Date(),
        })
        .where(eq(payment.id, paymentData.id))
        .returning();

      // Create or update subscription
      await this.createOrUpdateSubscription(
        paymentData.userId,
        paymentData.packageId,
        paymentData.id
      );

      // Clear caches
      await deleteCache(`payment:${paymentData.id}`);
      await deleteCache(cacheKeys.userPayments(paymentData.userId));

      logger.info(`Payment paid: ${paymentData.id} for invoice: ${invoiceId}`);
    } catch (error) {
      logger.error('Handle invoice paid error:', error);
      throw error;
    }
  }

  // Handle invoice expired webhook
  private static async handleInvoiceExpired(invoiceData: any): Promise<void> {
    try {
      const invoiceId = invoiceData.id;

      const [updatedPayment] = await db
        .update(payment)
        .set({
          status: 'expired',
          expiredAt: new Date(invoiceData.expiry_date),
          xenditResponse: invoiceData,
          updatedAt: new Date(),
        })
        .where(eq(payment.xenditInvoiceId, invoiceId))
        .returning();

      if (updatedPayment) {
        await deleteCache(`payment:${updatedPayment.id}`);
        await deleteCache(cacheKeys.userPayments(updatedPayment.userId));
        logger.info(`Payment expired: ${updatedPayment.id} for invoice: ${invoiceId}`);
      }
    } catch (error) {
      logger.error('Handle invoice expired error:', error);
      throw error;
    }
  }

  // Handle invoice cancelled webhook
  private static async handleInvoiceCancelled(invoiceData: any): Promise<void> {
    try {
      const invoiceId = invoiceData.id;

      const [updatedPayment] = await db
        .update(payment)
        .set({
          status: 'failed',
          failureReason: 'Cancelled by user',
          xenditResponse: invoiceData,
          updatedAt: new Date(),
        })
        .where(eq(payment.xenditInvoiceId, invoiceId))
        .returning();

      if (updatedPayment) {
        await deleteCache(`payment:${updatedPayment.id}`);
        await deleteCache(cacheKeys.userPayments(updatedPayment.userId));
        logger.info(`Payment cancelled: ${updatedPayment.id} for invoice: ${invoiceId}`);
      }
    } catch (error) {
      logger.error('Handle invoice cancelled error:', error);
      throw error;
    }
  }

  // Handle invoice failed webhook
  private static async handleInvoiceFailed(invoiceData: any): Promise<void> {
    try {
      const invoiceId = invoiceData.id;

      const [updatedPayment] = await db
        .update(payment)
        .set({
          status: 'failed',
          failureReason: invoiceData.failure_reason || 'Payment failed',
          xenditResponse: invoiceData,
          updatedAt: new Date(),
        })
        .where(eq(payment.xenditInvoiceId, invoiceId))
        .returning();

      if (updatedPayment) {
        await deleteCache(`payment:${updatedPayment.id}`);
        await deleteCache(cacheKeys.userPayments(updatedPayment.userId));
        logger.info(`Payment failed: ${updatedPayment.id} for invoice: ${invoiceId}`);
      }
    } catch (error) {
      logger.error('Handle invoice failed error:', error);
      throw error;
    }
  }

  // Create or update subscription
  private static async createOrUpdateSubscription(userId: string, packageId: string, paymentId: string): Promise<void> {
    try {
      // Get package details
      const [packageData] = await db
        .select()
        .from(paymentPackage)
        .where(eq(paymentPackage.id, packageId))
        .limit(1);

      if (!packageData) {
        logger.error(`Package not found: ${packageId}`);
        return;
      }

      // Check if user has an active subscription
      const [existingSubscription] = await db
        .select()
        .from(subscription)
        .where(and(eq(subscription.userId, userId), eq(subscription.status, 'active')))
        .limit(1);

      const now = new Date();
      const currentPeriodStart = now;
      const currentPeriodEnd = new Date(now.setMonth(now.getMonth() + 1)); // 1 month from now

      if (existingSubscription) {
        // Update existing subscription
        await db
          .update(subscription)
          .set({
            packageId,
            currentPeriodStart,
            currentPeriodEnd,
            updatedAt: now,
          })
          .where(eq(subscription.id, existingSubscription.id));
      } else {
        // Create new subscription
        const newSubscription = {
          id: uuidv4(),
          userId,
          packageId,
          status: 'active',
          currentPeriodStart,
          currentPeriodEnd,
          cancelAtPeriodEnd: false,
          createdAt: now,
          updatedAt: now,
        };

        await db.insert(subscription).values(newSubscription);
      }

      // Update user metadata in Supabase
      try {
        const supabaseAdmin = getSupabaseAdmin();
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          user_metadata: {
            subscription: 'active',
            package: packageData.name,
          },
        });
      } catch (error) {
        logger.error('Failed to update user metadata in Supabase:', error);
        // Don't throw error, subscription is still created
      }

      logger.info(`Subscription created/updated for user: ${userId}`);
    } catch (error) {
      logger.error('Create/update subscription error:', error);
      throw error;
    }
  }

  // Get user subscription
  static async getUserSubscription(userId: string): Promise<any> {
    try {
      const cacheKey = `user:${userId}:subscription`;

      // Try to get from cache
      const cached = await getCache(cacheKey);
      if (cached) {
        return cached;
      }

      const [subscriptionData] = await db
        .select({
          ...subscription,
          packageName: paymentPackage.name,
          packageDescription: paymentPackage.description,
          packageFeatures: paymentPackage.features,
          packageMaxEvents: paymentPackage.maxEvents,
          packageMaxInvitationsPerEvent: paymentPackage.maxInvitationsPerEvent,
        })
        .from(subscription)
        .leftJoin(paymentPackage, eq(subscription.packageId, paymentPackage.id))
        .where(and(eq(subscription.userId, userId), eq(subscription.status, 'active')))
        .limit(1);

      const result = subscriptionData || null;

      // Cache the result
      await setCache(cacheKey, result, 300); // 5 minutes cache

      return result;
    } catch (error) {
      logger.error('Get user subscription error:', error);
      throw error;
    }
  }

  // Cancel subscription
  static async cancelSubscription(userId: string): Promise<any> {
    try {
      const [subscriptionData] = await db
        .select()
        .from(subscription)
        .where(and(eq(subscription.userId, userId), eq(subscription.status, 'active')))
        .limit(1);

      if (!subscriptionData) {
        throw new NotFoundError('Active subscription not found');
      }

      const [updatedSubscription] = await db
        .update(subscription)
        .set({
          cancelAtPeriodEnd: true,
          updatedAt: new Date(),
        })
        .where(eq(subscription.id, subscriptionData.id))
        .returning();

      // Clear cache
      await deleteCache(`user:${userId}:subscription`);

      logger.info(`Subscription cancelled: ${subscriptionData.id} for user: ${userId}`);
      return updatedSubscription;
    } catch (error) {
      logger.error('Cancel subscription error:', error);
      throw error;
    }
  }
}
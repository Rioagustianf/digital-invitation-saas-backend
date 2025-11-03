import { Xendit, Invoice as XenditInvoice } from 'xendit-node';
import { logger } from '../utils/logger';

let xendit: Xendit;
let invoiceService: XenditInvoice;

export const initXendit = (): void => {
  try {
    xendit = new Xendit({
      secretKey: process.env.XENDIT_SECRET_KEY!,
    });

    invoiceService = xendit.Invoice;
    logger.info('Xendit initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize Xendit:', error);
    throw error;
  }
};

export const getXendit = (): Xendit => {
  if (!xendit) {
    throw new Error('Xendit not initialized. Call initXendit() first.');
  }
  return xendit;
};

export const getInvoiceService = (): XenditInvoice => {
  if (!invoiceService) {
    throw new Error('Xendit invoice service not initialized. Call initXendit() first.');
  }
  return invoiceService;
};

// Invoice creation helper
export const createInvoice = async (invoiceData: {
  externalId: string;
  amount: number;
  description: string;
  payerEmail: string;
  customer?: {
    given_names: string;
    email: string;
    mobile_number?: string;
  };
  items?: Array<{
    name: string;
    quantity: number;
    price: number;
    category?: string;
  }>;
  fees?: Array<{
    type: string;
    value: number;
  }>;
  shouldSendEmail?: boolean;
  successRedirectUrl?: string;
  failureRedirectUrl?: string;
  paymentMethods?: string[];
  expiryDate?: Date;
}) => {
  try {
    const invoice = await getInvoiceService().createInvoice({
      data: {
        external_id: invoiceData.externalId,
        amount: invoiceData.amount,
        description: invoiceData.description,
        invoice_duration: 86400, // 24 hours in seconds
        email: invoiceData.payerEmail,
        customer: invoiceData.customer,
        items: invoiceData.items,
        fees: invoiceData.fees,
        should_send_email: invoiceData.shouldSendEmail || false,
        success_redirect_url: invoiceData.successRedirectUrl,
        failure_redirect_url: invoiceData.failureRedirectUrl,
        payment_methods: invoiceData.paymentMethods,
        expiry_date: invoiceData.expiryDate,
      },
    });

    logger.info('Invoice created successfully:', invoice.id);
    return invoice;
  } catch (error) {
    logger.error('Failed to create Xendit invoice:', error);
    throw error;
  }
};

// Get invoice details
export const getInvoice = async (invoiceId: string) => {
  try {
    const invoice = await getInvoiceService().getInvoice({ invoiceId });
    return invoice;
  } catch (error) {
    logger.error('Failed to get Xendit invoice:', error);
    throw error;
  }
};

// Verify webhook signature
export const verifyWebhookSignature = (
  xIncomingSignature: string,
  requestBody: string
): boolean => {
  try {
    const crypto = require('crypto');
    const webhookToken = process.env.XENDIT_WEBHOOK_TOKEN!;

    if (!webhookToken) {
      logger.error('XENDIT_WEBHOOK_TOKEN not configured');
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookToken)
      .update(requestBody)
      .digest('hex');

    return xIncomingSignature === expectedSignature;
  } catch (error) {
    logger.error('Failed to verify webhook signature:', error);
    return false;
  }
};
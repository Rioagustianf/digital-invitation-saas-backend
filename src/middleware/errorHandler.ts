import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export const errorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let error = { ...err };
  error.message = err.message;

  // Log error
  logger.error('Error:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
  });

  // Drizzle ORM error handling
  if (err.message.includes('duplicate key')) {
    const message = 'Resource already exists';
    error = { ...error, statusCode: 409, message };
  }

  // Validation errors
  if (err.message.includes('validation')) {
    const message = 'Invalid input data';
    error = { ...error, statusCode: 400, message };
  }

  // JWT errors
  if (err.message.includes('jwt') || err.message.includes('token')) {
    const message = 'Invalid or expired token';
    error = { ...error, statusCode: 401, message };
  }

  // Database connection errors
  if (err.message.includes('ECONNREFUSED') || err.message.includes('connection')) {
    const message = 'Database connection error';
    error = { ...error, statusCode: 503, message };
  }

  // Redis connection errors
  if (err.message.includes('Redis')) {
    const message = 'Cache service unavailable';
    error = { ...error, statusCode: 503, message };
  }

  // Xendit errors
  if (err.message.includes('Xendit')) {
    const message = 'Payment service error';
    error = { ...error, statusCode: 502, message };
  }

  // Default error
  const statusCode = error.statusCode || 500;
  const message = error.message || 'Internal Server Error';

  res.status(statusCode).json({
    error: true,
    message,
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
      details: error,
    }),
  });
};

// Async error wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Custom error classes
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string = 'Resource not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class UnauthorizedError extends Error {
  constructor(message: string = 'Unauthorized access') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  constructor(message: string = 'Forbidden access') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class ConflictError extends Error {
  constructor(message: string = 'Resource conflict') {
    super(message);
    this.name = 'ConflictError';
  }
}

export class ServiceUnavailableError extends Error {
  constructor(message: string = 'Service temporarily unavailable') {
    super(message);
    this.name = 'ServiceUnavailableError';
  }
}
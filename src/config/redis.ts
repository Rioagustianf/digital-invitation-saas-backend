import Redis from 'ioredis';
import { logger } from '../utils/logger';

let redis: Redis;

export const connectRedis = async (): Promise<Redis> => {
  try {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      password: process.env.REDIS_PASSWORD || undefined,
      db: parseInt(process.env.REDIS_DB || '0'),
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    redis.on('connect', () => {
      logger.info('Redis connected successfully');
    });

    redis.on('error', (error) => {
      logger.error('Redis connection error:', error);
    });

    redis.on('close', () => {
      logger.warn('Redis connection closed');
    });

    await redis.connect();
    return redis;
  } catch (error) {
    logger.error('Failed to connect to Redis:', error);
    throw error;
  }
};

export const getRedis = (): Redis => {
  if (!redis) {
    throw new Error('Redis not initialized. Call connectRedis() first.');
  }
  return redis;
};

export const disconnectRedis = async (): Promise<void> => {
  if (redis) {
    await redis.disconnect();
    logger.info('Redis disconnected');
  }
};

// Redis utility functions for caching
export const cacheKeys = {
  invitation: (publicUrl: string) => `invitation:${publicUrl}`,
  eventInvitations: (eventId: string) => `event:${eventId}:invitations`,
  userEvents: (userId: string) => `user:${userId}:events`,
  userPayments: (userId: string) => `user:${userId}:payments`,
  analytics: (eventId: string, period: string) => `analytics:${eventId}:${period}`,
};

export const setCache = async (
  key: string,
  value: any,
  ttlSeconds: number = 3600
): Promise<void> => {
  try {
    await getRedis().setex(key, ttlSeconds, JSON.stringify(value));
  } catch (error) {
    logger.error('Failed to set cache:', error);
  }
};

export const getCache = async <T>(key: string): Promise<T | null> => {
  try {
    const cached = await getRedis().get(key);
    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    logger.error('Failed to get cache:', error);
    return null;
  }
};

export const deleteCache = async (key: string): Promise<void> => {
  try {
    await getRedis().del(key);
  } catch (error) {
    logger.error('Failed to delete cache:', error);
  }
};

export const invalidatePattern = async (pattern: string): Promise<void> => {
  try {
    const keys = await getRedis().keys(pattern);
    if (keys.length > 0) {
      await getRedis().del(...keys);
    }
  } catch (error) {
    logger.error('Failed to invalidate cache pattern:', error);
  }
};
import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import jwt from 'jsonwebtoken';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { db } from '../../db';
import { user } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { asyncHandler } from '../middleware/errorHandler';
import { logger } from '../utils/logger';
import { initSupabase, getSupabaseAdmin } from '../config/supabase';

const router = Router();

// Initialize Supabase
initSupabase();

// Register new user
router.post(
  '/register',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('name').trim().isLength({ min: 1, max: 100 }),
  ],
  asyncHandler(async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array(),
      });
    }

    const { email, password, name } = req.body;

    try {
      // Check if user already exists in our database
      const existingUser = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);

      if (existingUser.length > 0) {
        return res.status(409).json({
          error: 'User already exists',
          message: 'An account with this email already exists',
        });
      }

      // Create user in Supabase
      const supabaseAdmin = getSupabaseAdmin();
      const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        user_metadata: { name },
        email_confirm: true,
      });

      if (authError) {
        logger.error('Supabase user creation error:', authError);
        return res.status(400).json({
          error: 'Registration failed',
          message: authError.message,
        });
      }

      // Create user in our database
      const newUser = await db
        .insert(user)
        .values({
          id: authUser.user!.id,
          email,
          name,
        })
        .returning();

      logger.info(`User registered successfully: ${email}`);

      res.status(201).json({
        message: 'User registered successfully',
        user: {
          id: newUser[0].id,
          email: newUser[0].email,
          name: newUser[0].name,
        },
      });
    } catch (error) {
      logger.error('Registration error:', error);
      res.status(500).json({
        error: 'Registration failed',
        message: 'Internal server error',
      });
    }
  })
);

// Login user
router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
  ],
  asyncHandler(async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array(),
      });
    }

    const { email, password } = req.body;

    try {
      // Authenticate with Supabase
      const supabase = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_ANON_KEY!
      );

      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        logger.error('Supabase login error:', authError);
        return res.status(401).json({
          error: 'Login failed',
          message: 'Invalid email or password',
        });
      }

      // Get user from our database
      const userData = await db
        .select({
          id: user.id,
          email: user.email,
          name: user.name,
        })
        .from(user)
        .where(eq(user.id, authData.user!.id))
        .limit(1);

      if (userData.length === 0) {
        // Create user in our database if doesn't exist
        const newUser = await db
          .insert(user)
          .values({
            id: authData.user!.id,
            email: authData.user!.email || '',
            name: authData.user!.user_metadata?.name || email.split('@')[0],
          })
          .returning();

        userData.push(newUser[0]);
      }

      logger.info(`User logged in successfully: ${email}`);

      res.json({
        message: 'Login successful',
        user: {
          id: userData[0].id,
          email: userData[0].email,
          name: userData[0].name,
        },
        session: {
          accessToken: authData.session?.access_token,
          refreshToken: authData.session?.refresh_token,
          expiresAt: authData.session?.expires_at,
        },
      });
    } catch (error) {
      logger.error('Login error:', error);
      res.status(500).json({
        error: 'Login failed',
        message: 'Internal server error',
      });
    }
  })
);

// Refresh token
router.post(
  '/refresh',
  [
    body('refreshToken').notEmpty(),
  ],
  asyncHandler(async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array(),
      });
    }

    const { refreshToken } = req.body;

    try {
      const supabase = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_ANON_KEY!
      );

      const { data, error } = await supabase.auth.refreshSession({
        refresh_token: refreshToken,
      });

      if (error) {
        logger.error('Token refresh error:', error);
        return res.status(401).json({
          error: 'Token refresh failed',
          message: 'Invalid or expired refresh token',
        });
      }

      res.json({
        session: {
          accessToken: data.session?.access_token,
          refreshToken: data.session?.refresh_token,
          expiresAt: data.session?.expires_at,
        },
      });
    } catch (error) {
      logger.error('Token refresh error:', error);
      res.status(500).json({
        error: 'Token refresh failed',
        message: 'Internal server error',
      });
    }
  })
);

// Logout user
router.post(
  '/logout',
  asyncHandler(async (req: any, res: any) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    try {
      if (token) {
        const supabase = createClient(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_ANON_KEY!
        );

        await supabase.auth.signOut();
      }

      res.json({
        message: 'Logout successful',
      });
    } catch (error) {
      logger.error('Logout error:', error);
      res.status(500).json({
        error: 'Logout failed',
        message: 'Internal server error',
      });
    }
  })
);

// Get current user
router.get(
  '/me',
  asyncHandler(async (req: any, res: any) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token required',
      });
    }

    try {
      const supabase = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_ANON_KEY!,
        {
          global: {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        }
      );

      const { data: { user }, error } = await supabase.auth.getUser(token);

      if (error || !user) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid token',
        });
      }

      // Get user data from our database
      const userData = await db
        .select({
          id: user.id,
          email: user.email,
          name: user.name,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        })
        .from(user)
        .where(eq(user.id, user.id))
        .limit(1);

      res.json({
        user: userData[0] || {
          id: user.id,
          email: user.email,
          name: user.user_metadata?.name || user.email?.split('@')[0],
        },
      });
    } catch (error) {
      logger.error('Get user error:', error);
      res.status(500).json({
        error: 'Failed to get user',
        message: 'Internal server error',
      });
    }
  })
);

// Update user profile
router.put(
  '/me',
  [
    body('name').optional().trim().isLength({ min: 1, max: 100 }),
  ],
  asyncHandler(async (req: any, res: any) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array(),
      });
    }

    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];
    const { name } = req.body;

    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token required',
      });
    }

    try {
      const supabase = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_ANON_KEY!,
        {
          global: {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        }
      );

      const { data: { user }, error } = await supabase.auth.getUser(token);

      if (error || !user) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid token',
        });
      }

      // Update user in Supabase
      if (name) {
        const supabaseAdmin = getSupabaseAdmin();
        await supabaseAdmin.auth.admin.updateUserById(
          user.id,
          { user_metadata: { name } }
        );
      }

      // Update user in our database
      const updateData: any = {};
      if (name) updateData.name = name;
      updateData.updatedAt = new Date();

      const updatedUser = await db
        .update(user)
        .set(updateData)
        .where(eq(user.id, user.id))
        .returning();

      logger.info(`User profile updated: ${user.email}`);

      res.json({
        message: 'Profile updated successfully',
        user: {
          id: updatedUser[0].id,
          email: updatedUser[0].email,
          name: updatedUser[0].name,
        },
      });
    } catch (error) {
      logger.error('Update profile error:', error);
      res.status(500).json({
        error: 'Profile update failed',
        message: 'Internal server error',
      });
    }
  })
);

export default router;
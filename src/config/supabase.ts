import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { logger } from '../utils/logger';

let supabase: SupabaseClient;
let supabaseAdmin: SupabaseClient;

export const initSupabase = (): void => {
  try {
    // Client with anon key (for client-side operations)
    supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_ANON_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Admin client with service role key (for server-side operations)
    supabaseAdmin = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    logger.info('Supabase clients initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize Supabase:', error);
    throw error;
  }
};

export const getSupabase = (): SupabaseClient => {
  if (!supabase) {
    throw new Error('Supabase not initialized. Call initSupabase() first.');
  }
  return supabase;
};

export const getSupabaseAdmin = (): SupabaseClient => {
  if (!supabaseAdmin) {
    throw new Error('Supabase admin not initialized. Call initSupabase() first.');
  }
  return supabaseAdmin;
};

// Helper functions for user management
export const createUser = async (userData: {
  email: string;
  password?: string;
  user_metadata?: Record<string, any>;
}) => {
  try {
    const { data, error } = await getSupabaseAdmin().auth.admin.createUser({
      email: userData.email,
      password: userData.password || crypto.randomUUID().replace(/-/g, ''),
      user_metadata: userData.user_metadata || {},
      email_confirm: true,
    });

    if (error) {
      logger.error('Error creating user:', error);
      throw error;
    }

    return data.user;
  } catch (error) {
    logger.error('Failed to create user:', error);
    throw error;
  }
};

export const updateUserMetadata = async (
  userId: string,
  metadata: Record<string, any>
) => {
  try {
    const { data, error } = await getSupabaseAdmin().auth.admin.updateUserById(
      userId,
      { user_metadata: metadata }
    );

    if (error) {
      logger.error('Error updating user metadata:', error);
      throw error;
    }

    return data.user;
  } catch (error) {
    logger.error('Failed to update user metadata:', error);
    throw error;
  }
};

export const deleteUser = async (userId: string) => {
  try {
    const { error } = await getSupabaseAdmin().auth.admin.deleteUser(userId);

    if (error) {
      logger.error('Error deleting user:', error);
      throw error;
    }

    return true;
  } catch (error) {
    logger.error('Failed to delete user:', error);
    throw error;
  }
};
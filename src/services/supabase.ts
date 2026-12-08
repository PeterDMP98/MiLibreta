import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

export const EVIDENCE_BUCKET = 'evidence-photos';

const SECURE_STORE_CHUNK_SIZE = 1800;

function sanitizeSecureKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Chunked SecureStore adapter for Supabase Auth sessions.
 * Splits values exceeding 1800 characters to respect SecureStore's 2048-byte limit on Android/iOS.
 */
const chunkedSecureStorage = {
  async getItem(key: string): Promise<string | null> {
    const safeKey = sanitizeSecureKey(key);
    const countRaw = await SecureStore.getItemAsync(`${safeKey}_chunks`);
    if (countRaw) {
      const count = Number.parseInt(countRaw, 10);
      if (Number.isSafeInteger(count) && count > 0) {
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const part = await SecureStore.getItemAsync(`${safeKey}_chunk_${i}`);
          if (part === null) {
            return null;
          }
          parts.push(part);
        }
        return parts.join('');
      }
    }
    return SecureStore.getItemAsync(safeKey);
  },

  async setItem(key: string, value: string): Promise<void> {
    const safeKey = sanitizeSecureKey(key);
    await this.removeItem(key);

    if (value.length <= SECURE_STORE_CHUNK_SIZE) {
      await SecureStore.setItemAsync(safeKey, value);
      return;
    }

    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += SECURE_STORE_CHUNK_SIZE) {
      chunks.push(value.slice(offset, offset + SECURE_STORE_CHUNK_SIZE));
    }

    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      if (chunk !== undefined) {
        await SecureStore.setItemAsync(`${safeKey}_chunk_${i}`, chunk);
      }
    }
    await SecureStore.setItemAsync(`${safeKey}_chunks`, String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    const safeKey = sanitizeSecureKey(key);
    const countRaw = await SecureStore.getItemAsync(`${safeKey}_chunks`);
    if (countRaw) {
      const count = Number.parseInt(countRaw, 10);
      if (Number.isSafeInteger(count) && count > 0) {
        for (let i = 0; i < count; i += 1) {
          await SecureStore.deleteItemAsync(`${safeKey}_chunk_${i}`);
        }
      }
      await SecureStore.deleteItemAsync(`${safeKey}_chunks`);
    }
    await SecureStore.deleteItemAsync(safeKey);
  },
};

let supabaseClient: SupabaseClient | null = null;

function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !anonKey) {
    return null;
  }
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

export function getSupabaseClient(): SupabaseClient | null {
  const env = getSupabaseEnv();
  if (!env) {
    return null;
  }

  if (!supabaseClient) {
    supabaseClient = createClient(env.url, env.anonKey, {
      auth: {
        storage: chunkedSecureStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }

  return supabaseClient;
}

export interface AuthSessionInfo {
  userId: string;
  email: string;
  businessId: string;
}

interface BusinessRow {
  id: string;
  owner_id: string;
  name: string;
}

/**
 * Resolves the single shared business ledger for the authenticated owner account,
 * creating it automatically on first cloud login.
 */
export async function ensureUserBusiness(userId: string): Promise<string> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }

  const existing = await client
    .from('businesses')
    .select('id, owner_id, name')
    .eq('owner_id', userId)
    .maybeSingle<BusinessRow>();

  if (existing.error) {
    throw new Error(existing.error.message);
  }

  if (existing.data) {
    return existing.data.id;
  }

  const inserted = await client
    .from('businesses')
    .upsert({ owner_id: userId, name: 'MiLibreta' }, { onConflict: 'owner_id' })
    .select('id, owner_id, name')
    .single<BusinessRow>();

  if (inserted.error || !inserted.data) {
    throw new Error(inserted.error?.message ?? 'Could not initialize business record.');
  }

  return inserted.data.id;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthSessionInfo> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? 'Sign-in failed.');
  }

  const businessId = await ensureUserBusiness(data.user.id);
  return {
    userId: data.user.id,
    email: data.user.email ?? email.trim().toLowerCase(),
    businessId,
  };
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<{ session: AuthSessionInfo | null; requiresEmailConfirmation: boolean }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const { data, error } = await client.auth.signUp({
    email: normalizedEmail,
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data.session || !data.user) {
    return {
      session: null,
      requiresEmailConfirmation: true,
    };
  }

  const businessId = await ensureUserBusiness(data.user.id);
  return {
    session: {
      userId: data.user.id,
      email: data.user.email ?? normalizedEmail,
      businessId,
    },
    requiresEmailConfirmation: false,
  };
}

export async function signOutFromSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    return;
  }
  await client.auth.signOut();
}

export async function restoreActiveSession(): Promise<AuthSessionInfo | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user) {
    return null;
  }

  const user = data.session.user;
  const businessId = await ensureUserBusiness(user.id);
  return {
    userId: user.id,
    email: user.email ?? '',
    businessId,
  };
}

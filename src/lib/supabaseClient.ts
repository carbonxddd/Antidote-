import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { PatientProfile, RegimenMedication } from '../clinical/types';
import {
  buildProfileBackupPayload,
  parseAndValidateProfileBackup,
} from '../utils/profileBackup';

export interface RestoredSupabaseVault {
  patientProfile: PatientProfile;
  activeMeds: RegimenMedication[];
  exportedAt?: string;
}

const envMeta =
  typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
    : {};

const SUPABASE_URL = (envMeta.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = (envMeta.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL)
);

let cachedClient: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Checks whether a returning user already has a persisted Supabase auth session
 * or OAuth callback hash, avoiding eager SDK download for anonymous first-time visitors.
 */
export function hasStoredSupabaseSession(): boolean {
  if (!isSupabaseConfigured || typeof window === 'undefined') return false;
  try {
    if (
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('code=')
    ) {
      return true;
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && /^sb-[a-z0-9-]+-auth-token$/i.test(key)) {
        return true;
      }
    }
  } catch {
    // ignore storage access issues
  }
  return false;
}

export async function getSupabaseClientAsync(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return null;
  if (cachedClient) return cachedClient;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) => {
        cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        });
        return cachedClient;
      })
      .catch(() => {
        clientPromise = null;
        return null;
      });
  }
  return clientPromise;
}

export interface AuthValidationResult {
  ok: boolean;
  error?: string;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateAuthCredentials(params: {
  mode: 'signup' | 'signin';
  name?: string;
  email: string;
  password: string;
}): AuthValidationResult {
  const email = params.email.trim();
  const password = params.password;
  const name = (params.name ?? '').trim();

  if (params.mode === 'signup' && name.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }
  if (!SIMPLE_EMAIL_REGEX.test(email) || email.length > 254) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  return { ok: true };
}

export function buildSupabaseMetadataPayload(
  profile: PatientProfile,
  activeMeds: RegimenMedication[],
  displayName?: string
): Record<string, unknown> {
  const cleanedName = (displayName ?? profile.name ?? '').trim().slice(0, 80);
  const normalizedProfile: PatientProfile = {
    ...profile,
    name: cleanedName || profile.name,
  };
  const vault = buildProfileBackupPayload(normalizedProfile, activeMeds);
  return {
    full_name: cleanedName,
    antidote_vault_v1: vault,
  };
}

export function extractVaultFromSupabaseUser(
  user: Pick<User, 'user_metadata' | 'email'> | null | undefined
): { fullName: string; vault: RestoredSupabaseVault | null } {
  if (!user || !user.user_metadata || typeof user.user_metadata !== 'object') {
    return { fullName: '', vault: null };
  }
  const meta = user.user_metadata as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string' ? meta.full_name.trim().slice(0, 80) : '';

  if (!meta.antidote_vault_v1 || typeof meta.antidote_vault_v1 !== 'object') {
    return { fullName, vault: null };
  }

  try {
    const parsed = parseAndValidateProfileBackup(JSON.stringify(meta.antidote_vault_v1));
    if (parsed.ok) {
      return {
        fullName: fullName || parsed.data.patientProfile.name,
        vault: parsed.data,
      };
    }
  } catch {
    // ignore invalid metadata
  }
  return { fullName, vault: null };
}

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { PatientProfile, RegimenMedication } from '../clinical/types';
import {
  buildSupabaseMetadataPayload,
  extractVaultFromSupabaseUser,
  getSupabaseClientAsync,
  hasStoredSupabaseSession,
  isSupabaseConfigured,
  validateAuthCredentials,
} from '../lib/supabaseClient';
import { useClinical } from './ClinicalContext';

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

export interface AuthActionResult {
  ok: boolean;
  needsEmailConfirmation?: boolean;
  message?: string;
  error?: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isLoadingAuth: boolean;
  isSupabaseReady: boolean;
  syncState: CloudSyncState;
  lastSyncedAt: string | null;
  signUpWithEmail: (params: {
    name: string;
    email: string;
    password: string;
  }) => Promise<AuthActionResult>;
  signInWithEmail: (params: { email: string; password: string }) => Promise<AuthActionResult>;
  resendConfirmationEmail: (email: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  syncProfileToCloud: (opts?: {
    profile?: PatientProfile;
    meds?: RegimenMedication[];
    displayName?: string;
  }) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { patientProfile, setPatientProfile, activeMeds, setActiveMeds } = useClinical();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(() => hasStoredSupabaseSession());
  const [syncState, setSyncState] = useState<CloudSyncState>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const hydratedUserIdRef = useRef<string | null>(null);
  const latestProfileRef = useRef(patientProfile);
  const latestMedsRef = useRef(activeMeds);
  const lastPushedSnapshotRef = useRef<string>('');

  latestProfileRef.current = patientProfile;
  latestMedsRef.current = activeMeds;

  const hydrateFromUser = useCallback(
    (incomingUser: User | null) => {
      if (!incomingUser) {
        hydratedUserIdRef.current = null;
        setSyncState('idle');
        return;
      }
      if (hydratedUserIdRef.current === incomingUser.id) return;
      hydratedUserIdRef.current = incomingUser.id;

      const { fullName, vault } = extractVaultFromSupabaseUser(incomingUser);
      if (vault) {
        setPatientProfile(vault.patientProfile);
        setActiveMeds(vault.activeMeds);
        lastPushedSnapshotRef.current = JSON.stringify({
          profile: vault.patientProfile,
          meds: vault.activeMeds,
        });
        setSyncState('synced');
        setLastSyncedAt(vault.exportedAt || new Date().toISOString());
      } else if (fullName && !latestProfileRef.current.name.trim()) {
        setPatientProfile((prev) => ({ ...prev, name: fullName }));
      }
    },
    [setActiveMeds, setPatientProfile]
  );

  useEffect(() => {
    if (!hasStoredSupabaseSession()) {
      setIsLoadingAuth(false);
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    void getSupabaseClientAsync()
      .then((client) => {
        if (!active || !client) {
          if (active) setIsLoadingAuth(false);
          return;
        }
        client.auth
          .getSession()
          .then(({ data }) => {
            if (!active) return;
            setSession(data.session ?? null);
            setUser(data.session?.user ?? null);
            hydrateFromUser(data.session?.user ?? null);
          })
          .catch(() => {
            // Offline or unreachable — keep local profile usable
          })
          .finally(() => {
            if (active) setIsLoadingAuth(false);
          });

        const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return;
          setSession(nextSession ?? null);
          setUser(nextSession?.user ?? null);
          hydrateFromUser(nextSession?.user ?? null);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      })
      .catch(() => {
        if (active) setIsLoadingAuth(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [hydrateFromUser]);

  const syncProfileToCloud = useCallback(
    async (opts?: {
      profile?: PatientProfile;
      meds?: RegimenMedication[];
      displayName?: string;
    }): Promise<boolean> => {
      const client = await getSupabaseClientAsync();
      if (!client || !user) return false;

      const targetProfile = opts?.profile ?? latestProfileRef.current;
      const targetMeds = opts?.meds ?? latestMedsRef.current;
      const snapshotKey = JSON.stringify({ profile: targetProfile, meds: targetMeds });

      setSyncState('syncing');
      try {
        const metadata = buildSupabaseMetadataPayload(
          targetProfile,
          targetMeds,
          opts?.displayName ?? targetProfile.name
        );
        const { data, error } = await client.auth.updateUser({ data: metadata });
        if (error) {
          setSyncState('error');
          return false;
        }
        if (data.user) {
          setUser(data.user);
        }
        lastPushedSnapshotRef.current = snapshotKey;
        setSyncState('synced');
        setLastSyncedAt(new Date().toISOString());
        return true;
      } catch {
        setSyncState('error');
        return false;
      }
    },
    [user]
  );

  // Automatic debounced profile sync to Supabase whenever signed in and profile/meds change
  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    const currentSnapshot = JSON.stringify({ profile: patientProfile, meds: activeMeds });
    if (currentSnapshot === lastPushedSnapshotRef.current) return;

    const timer = setTimeout(() => {
      void syncProfileToCloud({ profile: patientProfile, meds: activeMeds });
    }, 1400);

    return () => clearTimeout(timer);
  }, [user, patientProfile, activeMeds, syncProfileToCloud]);

  const signUpWithEmail = useCallback(
    async (params: {
      name: string;
      email: string;
      password: string;
    }): Promise<AuthActionResult> => {
      const check = validateAuthCredentials({ mode: 'signup', ...params });
      if (!check.ok) {
        return { ok: false, error: check.error };
      }
      const client = await getSupabaseClientAsync();
      if (!client) {
        return { ok: false, error: 'Supabase is not configured yet.' };
      }

      const cleanedName = params.name.trim().slice(0, 80);
      const updatedProfile: PatientProfile = {
        ...latestProfileRef.current,
        name: cleanedName,
      };
      const metadata = buildSupabaseMetadataPayload(
        updatedProfile,
        latestMedsRef.current,
        cleanedName
      );

      try {
        const emailRedirectTo =
          typeof window !== 'undefined' ? window.location.origin : undefined;
        const { data, error } = await client.auth.signUp({
          email: params.email.trim(),
          password: params.password,
          options: {
            data: metadata,
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
          },
        });

        if (error) {
          return { ok: false, error: error.message };
        }

        // Save name into local profile immediately
        setPatientProfile(updatedProfile);

        // Supabase returns user without session when email confirmation is enabled
        if (data.user && !data.session) {
          return {
            ok: true,
            needsEmailConfirmation: true,
            message:
              'Account created! Check your email inbox for the confirmation link, then sign in.',
          };
        }

        if (data.session?.user) {
          hydratedUserIdRef.current = data.session.user.id;
          lastPushedSnapshotRef.current = JSON.stringify({
            profile: updatedProfile,
            meds: latestMedsRef.current,
          });
          setSession(data.session);
          setUser(data.session.user);
          setSyncState('synced');
          setLastSyncedAt(new Date().toISOString());
        }

        return {
          ok: true,
          message: `Welcome, ${cleanedName}! Your Antidote profile is now synced with Supabase.`,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not create account. Please try again.',
        };
      }
    },
    [setPatientProfile]
  );

  const signInWithEmail = useCallback(
    async (params: { email: string; password: string }): Promise<AuthActionResult> => {
      const check = validateAuthCredentials({ mode: 'signin', ...params });
      if (!check.ok) {
        return { ok: false, error: check.error };
      }
      const client = await getSupabaseClientAsync();
      if (!client) {
        return { ok: false, error: 'Supabase is not configured yet.' };
      }

      try {
        const { data, error } = await client.auth.signInWithPassword({
          email: params.email.trim(),
          password: params.password,
        });
        if (error) {
          return { ok: false, error: error.message };
        }
        if (data.session?.user) {
          setSession(data.session);
          setUser(data.session.user);
          hydrateFromUser(data.session.user);
        }
        return { ok: true, message: 'Signed in! Your Antidote profile is synced.' };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Sign-in failed. Please try again.',
        };
      }
    },
    [hydrateFromUser]
  );

  const resendConfirmationEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const client = await getSupabaseClientAsync();
      if (!client) return { ok: false, error: 'Supabase is not configured.' };
      const cleaned = email.trim();
      if (!cleaned) return { ok: false, error: 'Enter your email address first.' };
      try {
        const { error } = await client.auth.resend({
          type: 'signup',
          email: cleaned,
          options:
            typeof window !== 'undefined'
              ? { emailRedirectTo: window.location.origin }
              : undefined,
        });
        if (error) return { ok: false, error: error.message };
        return { ok: true, message: `Confirmation email resent to ${cleaned}.` };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not resend confirmation email.',
        };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = await getSupabaseClientAsync();
    if (client) {
      await client.auth.signOut().catch(() => {});
    }
    hydratedUserIdRef.current = null;
    lastPushedSnapshotRef.current = '';
    setSession(null);
    setUser(null);
    setSyncState('idle');
    setLastSyncedAt(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoadingAuth,
        isSupabaseReady: isSupabaseConfigured,
        syncState,
        lastSyncedAt,
        signUpWithEmail,
        signInWithEmail,
        resendConfirmationEmail,
        signOut,
        syncProfileToCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

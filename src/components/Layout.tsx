import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  HeartPulse,
  Home,
  Loader2,
  LogOut,
  Mail,
  Microscope,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import { isSamplePatientActive } from '../clinical/presets';
import { useAuth } from '../context/AuthContext';
import { useClinical } from '../context/ClinicalContext';
import { LegalCreditsModal, type LegalTab } from './LegalCreditsModal';
import { OfflineIndicator, PWAInstallButton } from './PWAStatusControls';

const NAV_ITEMS = [
  { to: '/', label: 'Home', mobileLabel: 'Home', end: true, icon: Home },
  { to: '/profile', label: 'My Profile', mobileLabel: 'Profile', end: false, icon: UserRound },
  { to: '/scanner', label: 'Safety Lab', mobileLabel: 'Check', end: false, icon: Microscope },
  { to: '/simulator', label: '3D Body', mobileLabel: 'Body', end: false, icon: HeartPulse },
  { to: '/arena', label: 'Trick the AI', mobileLabel: 'Trick AI', end: false, icon: ShieldAlert },
];

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );

  const { patientProfile, setPatientProfile } = useClinical();
  const {
    user,
    syncState,
    signUpWithEmail,
    signInWithEmail,
    resendConfirmationEmail,
    signOut,
    syncProfileToCloud,
  } = useAuth();

  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accountOpen]);

  const handleOpenAccount = () => {
    setAccountNotice(null);
    setFieldErrors({});
    setPendingConfirmEmail(null);
    setShowPassword(false);
    const metaName =
      typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
    const safeProfileName = isSamplePatientActive(patientProfile) ? '' : patientProfile.name;
    setFormName(metaName || safeProfileName || '');
    setFormEmail(user?.email || '');
    setFormPassword('');
    setAccountOpen(true);
  };

  const validateAuthFields = (): FieldErrors => {
    const errors: FieldErrors = {};
    const trimmedEmail = formEmail.trim();
    if (authMode === 'signup' && !formName.trim()) {
      errors.name = 'Enter your name so we can personalize your profile.';
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address (for example, maria@example.com).';
    }
    if (!formPassword) {
      errors.password =
        authMode === 'signup'
          ? 'Create a password with at least 6 characters.'
          : 'Enter your account password.';
    } else if (authMode === 'signup' && formPassword.length < 6) {
      errors.password = 'Password must be at least 6 characters long.';
    }
    return errors;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountNotice(null);
    setPendingConfirmEmail(null);

    const errors = validateAuthFields();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmittingAuth(true);
    try {
      const result =
        authMode === 'signup'
          ? await signUpWithEmail({
              name: formName,
              email: formEmail,
              password: formPassword,
            })
          : await signInWithEmail({
              email: formEmail,
              password: formPassword,
            });

      if (!result.ok) {
        setAccountNotice({
          type: 'error',
          text: result.error || 'Authentication failed. Please check your details.',
        });
        return;
      }

      if (result.needsEmailConfirmation) {
        setPendingConfirmEmail(formEmail.trim());
      }
      setFormPassword('');
      setFieldErrors({});
      setAccountNotice({
        type: 'ok',
        text: result.message || 'Success!',
      });
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmEmail) return;
    setIsSubmittingAuth(true);
    try {
      const res = await resendConfirmationEmail(pendingConfirmEmail);
      setAccountNotice({
        type: res.ok ? 'ok' : 'error',
        text: res.ok
          ? res.message || 'Confirmation link resent.'
          : res.error || 'Could not resend confirmation email.',
      });
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleSaveSignedInName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = formName.trim().slice(0, 80);
    if (!cleaned) {
      setFieldErrors({ name: 'Please enter a name to personalize your profile.' });
      return;
    }
    setFieldErrors({});
    const nextProfile = { ...patientProfile, name: cleaned };
    setPatientProfile(nextProfile);
    const synced = await syncProfileToCloud({ profile: nextProfile, displayName: cleaned });
    setAccountNotice({
      type: 'ok',
      text: synced
        ? `Saved "${cleaned}" and synced to your Supabase account.`
        : `Saved "${cleaned}" privately on this device.`,
    });
  };

  const handleManualSync = async () => {
    const ok = await syncProfileToCloud();
    setAccountNotice({
      type: ok ? 'ok' : 'error',
      text: ok
        ? 'Your health profile and active meds are synced with Supabase.'
        : 'Could not sync right now — your data remains safely saved on this device.',
    });
  };

  const handleSignOut = async () => {
    await signOut();
    setFormPassword('');
    setAccountNotice({
      type: 'ok',
      text: 'Signed out. Your local copy remains private on this device.',
    });
  };

  const displayFirstName = (() => {
    if (!isSamplePatientActive(patientProfile)) {
      const profileFirst = patientProfile.name.trim().split(' ')[0];
      if (profileFirst) return profileFirst;
    }
    const metaName =
      typeof user?.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name.trim().split(' ')[0]
        : '';
    if (metaName) return metaName;
    if (user?.email) return user.email.split('@')[0].slice(0, 14);
    return '';
  })();

  return (
    <div className="min-h-screen flex flex-col bg-[#EBE9E1] text-[#1E1916] pb-20 md:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#1E1916] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      <OfflineIndicator />

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#EBE9E1]/95 backdrop-blur-sm border-b border-[#D6D0C2] no-print">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className="font-editorial text-2xl font-extrabold tracking-tight text-[#C22F0A] hover:text-[#A82705] whitespace-nowrap shrink-0 min-h-[44px] inline-flex items-center transition-colors"
          >
            Antidote
          </Link>

          {/* Zone 2: Desktop Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#574C44]"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    isActive
                      ? 'text-[#A82705] border-[#E43D12] font-semibold'
                      : 'border-transparent hover:text-[#1E1916] hover:border-[#A12C52]/50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Optional Install App + Single-line Account CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              data-testid="header-backup-btn"
              onClick={handleOpenAccount}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
                user
                  ? 'bg-[#F7F5EE] border border-[#0F766E]/45 text-[#0B5D56] hover:bg-[#ECFDF5]'
                  : 'bg-[#C8300B] hover:bg-[#A82705] text-white shadow-xs'
              }`}
            >
              {user ? (
                <>
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>{displayFirstName || 'Account'}</span>
                  {syncState === 'syncing' && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-label="Syncing" />
                  )}
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      {/* Mobile Bottom Tab Bar (5 primary destinations, 44px+ touch targets) */}
      <nav
        aria-label="Mobile navigation"
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-[#F7F5EE]/98 backdrop-blur-md border-t border-[#D6D0C2] shadow-[0_-6px_20px_-10px_rgba(30,25,22,0.18)] no-print pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ to, mobileLabel, end, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-[#A82705]' : 'text-[#574C44] hover:text-[#1E1916]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-[#E43D12]"
                    />
                  )}
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="leading-none truncate max-w-full">{mobileLabel}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Supabase Account Sign Up / Sign In Modal (Full-screen sheet on mobile) */}
      {accountOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vault-modal-title"
          data-testid="private-vault-modal"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#181110]/55 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAccountOpen(false);
          }}
        >
          <div className="w-full h-full sm:h-auto sm:max-w-md sm:max-h-[92vh] rounded-none sm:rounded-2xl bg-[#F7F5EE] border-0 sm:border sm:border-[#D6D0C2] shadow-xl flex flex-col overflow-hidden">
            {/* Sheet Top Header */}
            <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-[#E1DDD2] flex items-center justify-between gap-3 shrink-0 bg-[#FAF8F4]">
              <div className="inline-flex items-center gap-2 text-[#0B5D56] text-xs font-semibold">
                {user ? <Cloud className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{user ? 'Account Connected' : 'Local AI · Optional Cloud Sync'}</span>
              </div>
              <button
                type="button"
                onClick={() => setAccountOpen(false)}
                aria-label="Close account dialog"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-xl text-[#574C44] hover:text-[#1E1916] hover:bg-[#E1DDD2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {user ? (
                <div className="space-y-4">
                  <div>
                    <h2 id="vault-modal-title" className="font-editorial text-2xl font-bold text-[#1E1916]">
                      Your Antidote Account
                    </h2>
                    <p className="mt-1.5 text-sm text-[#574C44] leading-relaxed">
                      Signed in as <strong className="text-[#1E1916]">{user.email}</strong>. Safety
                      checks run locally in your browser while your profile syncs across devices.
                    </p>
                  </div>

                  <form onSubmit={handleSaveSignedInName} className="space-y-2" noValidate>
                    <label
                      htmlFor="vault-display-name"
                      className="block text-xs font-semibold text-[#1E1916]"
                    >
                      Profile Name
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="vault-display-name"
                        type="text"
                        value={formName}
                        onChange={(e) => {
                          setFormName(e.target.value);
                          if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                        }}
                        aria-invalid={Boolean(fieldErrors.name)}
                        aria-describedby={fieldErrors.name ? 'vault-name-error' : undefined}
                        placeholder="Your name"
                        className="flex-1 min-h-[44px] px-3.5 text-sm bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916]"
                      />
                      <button
                        type="submit"
                        className="px-4 min-h-[44px] text-sm font-semibold text-white bg-[#A12C52] hover:bg-[#892243] rounded-xl transition-colors cursor-pointer shrink-0"
                      >
                        Save
                      </button>
                    </div>
                    {fieldErrors.name && (
                      <p
                        id="vault-name-error"
                        role="alert"
                        className="text-xs text-[#A82705] flex items-center gap-1.5"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {fieldErrors.name}
                      </p>
                    )}
                  </form>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleManualSync}
                      disabled={syncState === 'syncing'}
                      className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B5D56] hover:bg-[#084943] disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      {syncState === 'syncing' ? 'Syncing…' : 'Sync Profile Now'}
                    </button>
                    <button
                      type="button"
                      data-testid="auth-signout-btn"
                      onClick={handleSignOut}
                      className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#A82705] bg-[#FFF1EE] hover:bg-[#FFE3DC] border border-[#E43D12]/35 rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h2 id="vault-modal-title" className="font-editorial text-2xl font-bold text-[#1E1916]">
                      {authMode === 'signup' ? 'Create Your Account' : 'Sign In to Antidote'}
                    </h2>
                    <p className="mt-1.5 text-sm text-[#574C44] leading-relaxed">
                      Sync your health profile across devices. All safety checks and bottle scans
                      still run 100% locally in your browser.
                    </p>
                  </div>

                  {/* Sign Up / Sign In Segmented Switcher */}
                  <div
                    role="tablist"
                    aria-label="Account mode"
                    className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EBE9E1] border border-[#D6D0C2]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'signup'}
                      data-testid="auth-tab-signup"
                      onClick={() => {
                        setAuthMode('signup');
                        setAccountNotice(null);
                        setFieldErrors({});
                        setPendingConfirmEmail(null);
                      }}
                      className={`min-h-[44px] text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                        authMode === 'signup'
                          ? 'bg-[#1E1916] text-white shadow-2xs'
                          : 'text-[#574C44] hover:text-[#1E1916]'
                      }`}
                    >
                      Sign Up
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'signin'}
                      data-testid="auth-tab-signin"
                      onClick={() => {
                        setAuthMode('signin');
                        setAccountNotice(null);
                        setFieldErrors({});
                        setPendingConfirmEmail(null);
                      }}
                      className={`min-h-[44px] text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                        authMode === 'signin'
                          ? 'bg-[#1E1916] text-white shadow-2xs'
                          : 'text-[#574C44] hover:text-[#1E1916]'
                      }`}
                    >
                      Sign In
                    </button>
                  </div>

                  <form onSubmit={handleAuthSubmit} className="space-y-3.5" noValidate>
                    {authMode === 'signup' && (
                      <div>
                        <label htmlFor="auth-name" className="block text-xs font-semibold text-[#1E1916]">
                          Your Name
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          autoComplete="name"
                          value={formName}
                          onChange={(e) => {
                            setFormName(e.target.value);
                            if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                          }}
                          aria-invalid={Boolean(fieldErrors.name)}
                          aria-describedby={fieldErrors.name ? 'auth-name-error' : undefined}
                          placeholder="e.g., Maria"
                          className={`mt-1 w-full min-h-[44px] px-3.5 text-sm bg-white border rounded-xl text-[#1E1916] ${
                            fieldErrors.name ? 'border-[#C5320D]' : 'border-[#D6D0C2]'
                          }`}
                        />
                        {fieldErrors.name && (
                          <p
                            id="auth-name-error"
                            role="alert"
                            className="mt-1 text-xs text-[#A82705] flex items-center gap-1.5"
                          >
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {fieldErrors.name}
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label htmlFor="auth-email" className="block text-xs font-semibold text-[#1E1916]">
                        Email Address
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        value={formEmail}
                        onChange={(e) => {
                          setFormEmail(e.target.value);
                          if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                        }}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                        placeholder="you@example.com"
                        className={`mt-1 w-full min-h-[44px] px-3.5 text-sm bg-white border rounded-xl text-[#1E1916] ${
                          fieldErrors.email ? 'border-[#C5320D]' : 'border-[#D6D0C2]'
                        }`}
                      />
                      {fieldErrors.email && (
                        <p
                          id="auth-email-error"
                          role="alert"
                          className="mt-1 text-xs text-[#A82705] flex items-center gap-1.5"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-[#1E1916]"
                      >
                        Password
                      </label>
                      <div className="relative mt-1">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                          value={formPassword}
                          onChange={(e) => {
                            setFormPassword(e.target.value);
                            if (fieldErrors.password)
                              setFieldErrors((p) => ({ ...p, password: undefined }));
                          }}
                          aria-invalid={Boolean(fieldErrors.password)}
                          aria-describedby={fieldErrors.password ? 'auth-password-error' : undefined}
                          placeholder={
                            authMode === 'signup' ? 'At least 6 characters' : 'Enter your password'
                          }
                          className={`w-full min-h-[44px] pl-3.5 pr-12 text-sm bg-white border rounded-xl text-[#1E1916] ${
                            fieldErrors.password ? 'border-[#C5320D]' : 'border-[#D6D0C2]'
                          }`}
                        />
                        <button
                          type="button"
                          data-testid="auth-toggle-password"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-[#574C44] hover:text-[#1E1916] cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p
                          id="auth-password-error"
                          role="alert"
                          className="mt-1 text-xs text-[#A82705] flex items-center gap-1.5"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          {fieldErrors.password}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      data-testid="auth-submit-btn"
                      disabled={isSubmittingAuth}
                      className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#C8300B] hover:bg-[#A82705] disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {isSubmittingAuth ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {authMode === 'signup' ? 'Creating account…' : 'Signing in…'}
                        </>
                      ) : authMode === 'signup' ? (
                        'Create Free Account'
                      ) : (
                        'Sign In'
                      )}
                    </button>
                  </form>

                  {pendingConfirmEmail && (
                    <button
                      type="button"
                      disabled={isSubmittingAuth}
                      onClick={handleResendConfirmation}
                      className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold text-[#892243] bg-[#FFF0F4] hover:bg-[#FFE2EB] border border-[#A12C52]/35 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Mail className="w-4 h-4" />
                      Resend confirmation email
                    </button>
                  )}

                  <p className="text-xs text-[#574C44] pt-2 border-t border-[#E1DDD2]">
                    Prefer an offline file backup? Export or restore JSON anytime from{' '}
                    <Link
                      to="/profile"
                      onClick={() => setAccountOpen(false)}
                      className="font-semibold text-[#892243] underline underline-offset-2"
                    >
                      My Profile
                    </Link>
                    .
                  </p>
                </div>
              )}

              {/* Status / Error Banner */}
              {accountNotice && (
                <div
                  role={accountNotice.type === 'error' ? 'alert' : 'status'}
                  data-testid="auth-notice-banner"
                  className={`mt-4 p-3.5 rounded-xl text-xs sm:text-sm flex items-start gap-2 ${
                    accountNotice.type === 'ok'
                      ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B5D56]'
                      : 'bg-[#FFF1EE] border border-[#E43D12]/40 text-[#A82705]'
                  }`}
                >
                  {accountNotice.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{accountNotice.text}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Legal & Credits Modal */}
      <LegalCreditsModal
        activeTab={legalTab}
        onSelectTab={setLegalTab}
        onClose={() => setLegalTab(null)}
      />

      {/* Footer with Terms of Service, Privacy, and Credits */}
      <footer className="border-t border-[#D6D0C2] bg-[#E1DDD2] mt-16 no-print">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-8 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="font-editorial text-lg font-extrabold text-[#A82705]">Antidote</p>
              <p className="mt-1 text-xs text-[#574C44] leading-relaxed">
                Educational safety check only — not medical advice. Runs locally on your device;
                optional online checks read public US FDA &amp; NIH drug labels.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#574C44]">
              <Link to="/profile" className="min-h-[44px] inline-flex items-center hover:text-[#A82705] transition-colors">
                My Profile
              </Link>
              <Link to="/scanner" className="min-h-[44px] inline-flex items-center hover:text-[#A82705] transition-colors">
                Safety Lab
              </Link>
              <Link to="/simulator" className="min-h-[44px] inline-flex items-center hover:text-[#A82705] transition-colors">
                3D Body
              </Link>
              <Link to="/arena" className="min-h-[44px] inline-flex items-center hover:text-[#A82705] transition-colors">
                Trick the AI
              </Link>
            </div>
          </div>

          <div className="pt-4 border-t border-[#CFC8B8] flex flex-wrap items-center justify-between gap-3 text-xs text-[#574C44]">
            <p>© {new Date().getFullYear()} Antidote</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-medium">
              <button
                type="button"
                data-testid="footer-terms-btn"
                onClick={() => setLegalTab('terms')}
                className="min-h-[44px] inline-flex items-center hover:text-[#892243] underline-offset-4 hover:underline transition-colors cursor-pointer"
              >
                Terms of Service
              </button>
              <button
                type="button"
                data-testid="footer-privacy-btn"
                onClick={() => setLegalTab('privacy')}
                className="min-h-[44px] inline-flex items-center hover:text-[#892243] underline-offset-4 hover:underline transition-colors cursor-pointer"
              >
                Privacy
              </button>
              <button
                type="button"
                data-testid="footer-credits-btn"
                onClick={() => setLegalTab('credits')}
                className="min-h-[44px] inline-flex items-center hover:text-[#892243] underline-offset-4 hover:underline transition-colors cursor-pointer"
              >
                Credits
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

import React, { useState } from 'react';
import { Lock, LogOut, Mail, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const AuthModal: React.FC = () => {
  const {
    user,
    isConfigured,
    authModalOpen,
    closeAuthModal,
    signInWithEmail,
    signUpWithEmail,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (res.error) setError(res.error);
      } else {
        const res = await signUpWithEmail(email, password, displayName);
        if (res.error) setError(res.error);
        else if (res.needsConfirmation) {
          setMessage('Account created. Check your email to confirm, then sign in.');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Account sign in"
    >
      <div className="w-full max-w-md rounded-xl border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] p-6 shadow-xl dark:border-[rgba(244,239,229,0.16)] dark:bg-[#201E1A]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#1C1915] dark:text-[#F4EFE5]">
            {user ? 'Your Account' : mode === 'signin' ? 'Sign in to MarketMind' : 'Create Account'}
          </h2>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close account modal"
            className="rounded-md p-1 text-[#635B50] hover:bg-[#EBE6DA] dark:text-[#9D9587] dark:hover:bg-[#282520]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#EBE6DA]/60 p-3 text-sm dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]">
              <p className="text-xs text-[#635B50] dark:text-[#9D9587]">Signed in as</p>
              <p className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">{user.email}</p>
            </div>
            <p className="text-xs text-[#474139] dark:text-[#C6BEB0]">
              Your watchlists, portfolios, paper account, and verified prediction ledger are synced to your private Supabase account. Old local predictions stay as local history and are excluded from scoring.
            </p>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                closeAuthModal();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
            >
              <LogOut className="h-4 w-4" />
              Sign out (return to Demo Mode)
            </button>
          </div>
        ) : !isConfigured ? (
          <div className="mt-4 space-y-3 text-sm text-[#474139] dark:text-[#C6BEB0]">
            <p>Supabase login is not configured in this environment. You can keep using MarketMind in Demo Mode.</p>
            <button
              type="button"
              onClick={closeAuthModal}
              className="w-full rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
            >
              Continue in Demo Mode
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#474139] dark:text-[#C6BEB0]">
                  Display name (optional)
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={80}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-white px-3 py-2 text-sm text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.16)] dark:bg-[#171613] dark:text-[#F4EFE5]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#474139] dark:text-[#C6BEB0]">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#635B50]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.16)] dark:bg-[#171613] dark:text-[#F4EFE5]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#474139] dark:text-[#C6BEB0]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#635B50]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-[rgba(28,25,21,0.14)] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.16)] dark:bg-[#171613] dark:text-[#F4EFE5]"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-md bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}
            {message && (
              <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {submitting ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signin' ? 'signup' : 'signin');
                  setError(null);
                  setMessage(null);
                }}
                className="font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
              </button>
              <button
                type="button"
                onClick={closeAuthModal}
                className="text-[#635B50] hover:underline dark:text-[#9D9587]"
              >
                Continue in Demo Mode
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

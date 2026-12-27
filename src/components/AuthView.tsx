import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { User } from '../types';
import { ConceptMark, PWAInstallButton } from './KernoMark';

interface AuthViewProps {
  needsAdminSetup: boolean;
  onAuthenticated: (user: User) => void;
  onAdminSetupComplete: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  needsAdminSetup,
  onAuthenticated,
  onAdminSetupComplete,
}) => {
  const [tab, setTab] = useState<'login' | 'request'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({ username, displayName: displayName || 'Local Admin', password }),
      });
      onAdminSetupComplete();
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create local admin');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/request-account', {
        method: 'POST',
        body: JSON.stringify({ username, displayName, password, reason }),
      });
      setSuccessMsg(res.message);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setReason('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit account request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] safe-bottom bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-6 pb-4 sm:pb-5 safe-auth-header flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <ConceptMark className="w-7 h-7 sm:w-8 sm:h-8" />
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">Concept</span>
        </div>
        <PWAInstallButton />
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <section className="hidden lg:block lg:col-span-6 space-y-6">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400 tracking-wide">
            Workspace · Canvas · Diagrams
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
            Notes, hand-drawn sketches, and diagrams synced everywhere.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            Organize workspaces with hierarchical folders, write Markdown with live preview and backlinks, sketch ideas freely, and map systems—online or offline.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Preview First</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Clean reading mode by default with one-click editing and auto-save.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Offline Ready</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Installable PWA with IndexedDB queuing and live WebSocket sync.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Controlled Access</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Admin-managed accounts, roles, permissions, and expiring share links.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
            {needsAdminSetup ? (
              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div className="flex items-center gap-2.5 text-blue-600 dark:text-blue-400">
                  <ShieldCheck className="w-5 h-5" />
                  <span className="text-xs font-semibold tracking-wide">Initial Local Admin Setup</span>
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Claim Administrator Account
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  No environment admin credentials are configured yet. Create the primary local administrator account to manage users and approve access requests.
                </p>

                {error && (
                  <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    autoComplete="username"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Local Admin"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Admin Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm py-2.5 px-4 transition-colors disabled:opacity-50 min-h-[44px]"
                >
                  <span>{loading ? 'Setting up…' : 'Create Local Admin'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <>
                <div className="hidden lg:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      tab === 'login'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('request');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      tab === 'request'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Request Account
                  </button>
                </div>

                {error && (
                  <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                {successMsg && (
                  <div className="mb-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <div className={tab === 'request' ? 'block lg:hidden' : 'block'}>
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                        Sign in to Concept
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Enter the username and password assigned by your administrator.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="username"
                        autoComplete="username"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white font-medium text-sm py-2.5 px-4 transition-opacity disabled:opacity-50 min-h-[44px]"
                    >
                      <Lock className="w-4 h-4" />
                      <span>{loading ? 'Signing in…' : 'Sign In'}</span>
                    </button>
                  </form>
                </div>

                {tab === 'request' && (
                  <form onSubmit={handleRequestAccount} className="hidden lg:block space-y-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                        Request Access
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Self-registration is disabled. Requests require administrator approval before you can sign in.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Desired Username
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="jdoe"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Display Name
                        </label>
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Jane Doe"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Note for Administrator
                      </label>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Team or project context"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm py-2.5 px-4 transition-colors disabled:opacity-50 min-h-[44px]"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{loading ? 'Submitting…' : 'Submit Request'}</span>
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { BackendRole } from '../../types/backend';
import { waitForBackend } from '../../services/apiClient';
import { ShieldCheck, Lock, Mail, ArrowRight, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { ResetPasswordForm } from './ResetPasswordForm';

interface LoginPageProps {
  onSuccess?: () => void;
  /** Reset token read from the URL fragment (#reset=...); opens the "choose a new password" form. */
  resetToken?: string | null;
  /** Called when the reset flow ends (success or "back to sign in") so the token can be discarded. */
  onResetFlowFinished?: () => void;
}

interface SampleUser {
  role: BackendRole;
  label: string;
  email: string;
  pass: string;
}

// The hosted site has different accounts from a local database, and no password for them belongs in a public
// bundle: there the buttons fill in the email only. The local list is dropped from hosted builds.
const sampleUsers: SampleUser[] = import.meta.env.VITE_API_URL
  ? [
      { role: 'MANAGER', label: 'Manager', email: 'manager@procureflow.demo', pass: '' },
      { role: 'PROCUREMENT_OFFICER', label: 'Procurement', email: 'procurement@procureflow.demo', pass: '' },
      { role: 'FINANCE_OFFICER', label: 'Finance', email: 'finance@procureflow.demo', pass: '' },
      { role: 'EMPLOYEE', label: 'Employee', email: 'employee@procureflow.demo', pass: '' },
    ]
  : [
      { role: 'ADMIN', label: 'Admin (System)', email: 'admin@procureflow.com', pass: 'Admin@123' },
      { role: 'MANAGER', label: 'Manager (Sarah)', email: 'manager@procureflow.com', pass: 'Manager@123' },
      { role: 'PROCUREMENT_OFFICER', label: 'Procurement (Alex)', email: 'procurement@procureflow.com', pass: 'Procurement@123' },
      { role: 'FINANCE_OFFICER', label: 'Finance (Frank)', email: 'finance@procureflow.com', pass: 'Finance@123' },
      { role: 'EMPLOYEE', label: 'Employee (Emma)', email: 'employee@procureflow.com', pass: 'Employee@123' },
    ];

type Mode = 'login' | 'forgot' | 'reset';

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, resetToken = null, onResetFlowFinished }) => {
  const { login, logout, isAuthenticated } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(resetToken ? 'reset' : 'login');
  const [prevResetToken, setPrevResetToken] = useState<string | null>(resetToken);

  const [serverStarting, setServerStarting] = useState(false);

  // Start waking the hosted backend as soon as the page opens; mention it only if it is not already awake.
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => setServerStarting(true), 1500);
    waitForBackend().then((ready) => {
      clearTimeout(timer);
      if (!active) return;
      setServerStarting(false);
      if (!ready) setError('The server did not start in time. Please wait a minute and try again.');
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  // A new reset link opened while this page is shown switches to the reset form.
  if (resetToken !== prevResetToken) {
    setPrevResetToken(resetToken);
    if (resetToken) setMode('reset');
  }

  const backToLogin = () => {
    setMode('login');
    setError(null);
    onResetFlowFinished?.();
  };

  const handleResetSuccess = (message: string) => {
    // Any existing session belongs to the old password: sign out so the user signs in again.
    if (isAuthenticated) logout();
    setPassword('');
    setNotice(message);
    backToLogin();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      await login(email, password);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Login failed. Please verify credentials or backend availability.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectUser = (u: typeof sampleUsers[0]) => {
    setEmail(u.email);
    setPassword(u.pass);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Brand Header matching existing ProcureFlow styling */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center text-white font-bold text-xl shadow-md mb-3">
            PF
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>ProcureFlow</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Intelligent Purchase &amp; Procurement Management Platform
          </p>
        </div>

        {/* Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          {mode === 'forgot' && <ForgotPasswordForm initialEmail={email} onBack={backToLogin} />}
          {mode === 'reset' && resetToken && (
            <ResetPasswordForm
              token={resetToken}
              onSuccess={handleResetSuccess}
              onCancel={backToLogin}
              onRequestNewLink={() => {
                onResetFlowFinished?.();
                setMode('forgot');
              }}
            />
          )}
          {(mode === 'login' || (mode === 'reset' && !resetToken)) && (
          <>
          <h2 className="text-base font-bold text-slate-900 mb-1">
            Sign in to your account
          </h2>
          <p className="text-xs text-slate-500 mb-6">
            Enter your email and password to continue
          </p>

          {notice && (
            <div role="status" className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 text-emerald-800 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {serverStarting && (
            <div role="status" className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
              The server is waking up. This can take up to two minutes. You can sign in now and it will finish
              as soon as the server is ready.
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Corporate Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="username"
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode('forgot');
                  }}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50"
            >
              <span>{loading ? (serverStarting ? 'Waiting for the server...' : 'Authenticating...') : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Backend User Quick Fill */}
          <div className="mt-6 pt-6 border-t border-slate-100">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              <span>{import.meta.env.VITE_API_URL ? 'Demo accounts (fills in the email):' : 'Standard Backend Accounts (Prefill):'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sampleUsers.map((p) => (
                <button
                  key={p.role}
                  type="button"
                  onClick={() => handleSelectUser(p)}
                  className={`text-left p-2 rounded-lg border text-xs transition-colors ${
                    email === p.email
                      ? 'border-indigo-600 bg-indigo-50/50 text-indigo-900 font-medium'
                      : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="font-semibold text-slate-900 truncate">{p.label}</div>
                  <div className="text-[10px] text-slate-500 font-mono truncate">{p.email}</div>
                </button>
              ))}
            </div>
          </div>
          </>
          )}
        </div>

        {/* Security Badge */}
        <div className="mt-6 text-center text-xs text-slate-400">
          Enterprise Procurement Platform · JWT Authentication Active
        </div>
      </div>
    </div>
  );
};

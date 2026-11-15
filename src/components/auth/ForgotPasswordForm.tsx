import React, { useState } from 'react';
import { Mail, ArrowLeft, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { authService } from '../../services/apiServices';

interface ForgotPasswordFormProps {
  initialEmail?: string;
  onBack: () => void;
}

const GENERIC_CONFIRMATION =
  'If an account exists for that email address, a password reset link has been sent. The link expires in 30 minutes.';

export const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({ initialEmail = '', onBack }) => {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authService.forgotPassword(email);
      setConfirmation(res?.message || GENERIC_CONFIRMATION);
    } catch (err: any) {
      setError(
        err?.status === 429
          ? err.message
          : err?.status === 400
            ? 'Please enter a valid email address.'
            : 'The request could not be sent. Please check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 className="text-base font-bold text-slate-900 mb-1">Reset your password</h2>
      <p className="text-xs text-slate-500 mb-6">
        Enter your account email address and we will send you a link to choose a new password.
      </p>

      {confirmation ? (
        <div role="status" className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 text-emerald-800 text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{confirmation}</span>
        </div>
      ) : (
        <>
          {error && (
            <div role="alert" className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Corporate Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  id="forgot-email"
                  type="email"
                  required
                  maxLength={100}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50"
            >
              <span>{loading ? 'Sending...' : 'Send reset link'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </>
      )}

      <button
        type="button"
        onClick={onBack}
        className="mt-4 w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to sign in</span>
      </button>
    </div>
  );
};

import React, { useState } from 'react';
import { Lock, ArrowLeft, ArrowRight, AlertCircle } from 'lucide-react';
import { authService } from '../../services/apiServices';
import { passwordPolicyViolation } from '../../utils/passwordReset';

interface ResetPasswordFormProps {
  /** Raw token read from the URL fragment; kept in memory only. */
  token: string;
  /** Called after a successful reset with the server's confirmation message. */
  onSuccess: (message: string) => void;
  /** Leave the reset screen (back to sign in). */
  onCancel: () => void;
  /** Open the "send me a new link" form (e.g. after an expired link). */
  onRequestNewLink: () => void;
}

export const ResetPasswordForm: React.FC<ResetPasswordFormProps> = ({ token, onSuccess, onCancel, onRequestNewLink }) => {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(false);

  const policyProblem = password ? passwordPolicyViolation(password) : null;
  const mismatch = confirm.length > 0 && confirm !== password;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const problem = passwordPolicyViolation(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.resetPassword(token, password);
      setPassword('');
      setConfirm('');
      onSuccess(res?.message || 'Your password has been reset. You can now sign in with your new password.');
    } catch (err: any) {
      const message: string = err?.message || 'The password could not be reset. Please try again.';
      setLinkInvalid(err?.status === 400 && /invalid or has expired/i.test(message));
      setError(err?.status === 0 ? 'The server could not be reached. Please try again.' : message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 className="text-base font-bold text-slate-900 mb-1">Choose a new password</h2>
      <p className="text-xs text-slate-500 mb-6">
        Use at least 12 characters with three of: lowercase, uppercase, digits, symbols.
      </p>

      {error && (
        <div role="alert" className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-rose-800 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>
            {error}
            {linkInvalid && (
              <>
                {' '}
                <button type="button" onClick={onRequestNewLink} className="font-semibold underline">
                  Request a new link
                </button>
              </>
            )}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reset-new-password" className="block text-xs font-semibold text-slate-700 mb-1">
            New password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              id="reset-new-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          {policyProblem && <p className="mt-1 text-[11px] text-amber-700">{policyProblem}</p>}
        </div>

        <div>
          <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1">
            Confirm new password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              id="reset-confirm-password"
              type="password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          {mismatch && <p className="mt-1 text-[11px] text-amber-700">The two passwords do not match.</p>}
        </div>

        <button
          type="submit"
          disabled={loading || !password || !!policyProblem || password !== confirm}
          className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50"
        >
          <span>{loading ? 'Saving...' : 'Reset password'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <button
        type="button"
        onClick={onCancel}
        className="mt-4 w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to sign in</span>
      </button>
    </div>
  );
};

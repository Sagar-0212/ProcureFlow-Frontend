import React, { useState, useEffect } from 'react';
import { useProcurement } from '../../context/ProcurementContext';
import { ApprovalResponseDto } from '../../types/backend';
import {
  AlertCircle,
  ShieldCheck,
  Clock,
  Check,
  X,
} from 'lucide-react';

export const ApprovalsView: React.FC = () => {
  const {
    currentUser,
    approvalRules,
    pendingApprovals,
    fetchPendingApprovals,
    approveApproval,
    rejectApproval,
    moduleErrors,
    isLoading,
  } = useProcurement();

  const [activeModalApproval, setActiveModalApproval] = useState<ApprovalResponseDto | null>(null);
  const [modalAction, setModalAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [comments, setComments] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Authorization is decided by the backend per approval (configured rule role, ADMIN override).
  // The UI mirrors it only to enable/disable controls; the backend returns 403 for anything else.
  const isAdmin = currentUser.role === 'ADMIN';
  const canDecide = (appr: ApprovalResponseDto) => isAdmin || (!!appr.requiredRole && currentUser.role === appr.requiredRole);
  const isOverride = (appr: ApprovalResponseDto) => isAdmin && !!appr.requiredRole && appr.requiredRole !== 'ADMIN';

  useEffect(() => {
    fetchPendingApprovals();
  }, [fetchPendingApprovals]);

  const handleOpenAction = (approval: ApprovalResponseDto, action: 'APPROVE' | 'REJECT') => {
    setActiveModalApproval(approval);
    setModalAction(action);
    setComments(
      action === 'APPROVE'
        ? 'Verified against departmental budget and operational roadmap. Approved for vendor quotation.'
        : ''
    );
    setError(null);
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalApproval || isSubmitting) return;
    setError(null);

    if (modalAction === 'REJECT' && !comments.trim()) {
      setError('A rejection reason is strictly required by audit governance.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (modalAction === 'APPROVE') {
        await approveApproval(activeModalApproval.id, comments.trim() || undefined);
      } else {
        await rejectApproval(activeModalApproval.id, comments.trim());
      }
      setActiveModalApproval(null);
    } catch (err: any) {
      setError(err?.message || 'Operation failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Approval Center
          </h1>
          <p className="text-xs text-slate-500">
            Enforces departmental budget thresholds, multi-tier approval delegation, and audit verification
          </p>
        </div>

        <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 text-xs">
          <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Each requisition requires the role configured on its approval rule; <strong>ADMIN</strong> may override (audited). Your role: <strong>{currentUser.role}</strong>.</span>
        </div>
      </div>

      {moduleErrors['approvals'] && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center justify-between">
          <span>{moduleErrors['approvals']}</span>
          <button
            onClick={() => fetchPendingApprovals()}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Approval Rules Reference Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-bold text-slate-900 uppercase tracking-wide mb-2 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-600" />
          <span>Active Organization Approval Threshold Rules</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {approvalRules.map((rule) => (
            <div key={rule.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div className="font-semibold text-slate-900 flex items-center justify-between">
                <span>Tier {rule.approvalLevel}: {rule.requiredRole}</span>
                <span className="font-mono text-slate-600">
                  ${rule.minAmount.toLocaleString()} – ${rule.maxAmount >= 1000000 ? 'Unlimited' : rule.maxAmount.toLocaleString()}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {rule.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Pending Requisitions Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Pending Requisitions Requiring Action ({pendingApprovals.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Managerial review gate before RFQ quotation stage
          </span>
        </div>

        {isLoading && pendingApprovals.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            Loading pending approvals from backend...
          </div>
        ) : pendingApprovals.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No requisitions currently awaiting your authorization.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingApprovals.map((appr) => {
              const isOwnRequest =
                Boolean(currentUser.email && appr.requestedByEmail &&
                currentUser.email.toLowerCase() === appr.requestedByEmail.toLowerCase());

              return (
                <div key={appr.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono font-bold text-slate-900 text-sm">
                        {appr.purchaseRequestNumber}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs font-semibold text-slate-700">
                        {appr.requestedByName || appr.requestedByEmail || 'Requester'}
                      </span>
                      {appr.requestedByEmail && (
                        <span className="text-xs text-slate-400">({appr.requestedByEmail})</span>
                      )}
                      <span className="text-[11px] font-mono text-slate-400">
                        Submitted {new Date(appr.createdAt).toLocaleDateString()}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-100 text-amber-800 border border-amber-200">
                        {appr.status}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-indigo-50 text-indigo-800 border border-indigo-200">
                        Requires {appr.requiredRole || 'rule role'}
                      </span>
                    </div>

                    {appr.purchaseRequestTitle && (
                      <p className="text-xs text-slate-600 leading-relaxed font-medium">
                        {appr.purchaseRequestTitle}
                      </p>
                    )}

                    {appr.comments && (
                      <p className="text-xs text-slate-500 italic">
                        "{appr.comments}"
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500 uppercase font-medium">Requisition Total</div>
                      <div className="text-base font-bold font-mono text-slate-900">
                        ${Number(appr.totalAmount || 0).toLocaleString()}
                      </div>
                    </div>

                    {canDecide(appr) ? (
                      isOwnRequest ? (
                        <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg font-medium">
                          Self-approval prohibited
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleOpenAction(appr, 'REJECT')}
                            disabled={isSubmitting}
                            className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                          <button
                            onClick={() => handleOpenAction(appr, 'APPROVE')}
                            disabled={isSubmitting}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isOverride(appr) ? 'Approve (ADMIN override)' : 'Approve'}</span>
                          </button>
                        </div>
                      )
                    ) : (
                      <span className="text-xs text-slate-400 italic px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg">
                        Requires {appr.requiredRole || 'the configured role'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {activeModalApproval && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className={`px-6 py-4 border-b flex items-center justify-between ${
              modalAction === 'APPROVE' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}>
              <div>
                <h3 className="text-base font-bold">
                  {modalAction === 'APPROVE' ? 'Approve Requisition' : 'Reject Requisition'} — {activeModalApproval.purchaseRequestNumber}
                </h3>
                <p className="text-xs opacity-80">
                  Total amount: ${Number(activeModalApproval.totalAmount || 0).toLocaleString()} · Requested by {activeModalApproval.requestedByName || activeModalApproval.requestedByEmail}
                </p>
              </div>
              <button
                onClick={() => !isSubmitting && setActiveModalApproval(null)}
                disabled={isSubmitting}
                className="p-1 rounded hover:bg-black/10 transition-colors disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleConfirmAction} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Manager Review Remarks &amp; Audit Comments {modalAction === 'REJECT' && <span className="text-rose-500">*</span>}
                </label>
                <textarea
                  rows={3}
                  required={modalAction === 'REJECT'}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={
                    modalAction === 'APPROVE'
                      ? 'e.g. Verified against departmental budget and operational roadmap. Approved for vendor quotation.'
                      : 'Provide explicit business reason for rejection...'
                  }
                  className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:bg-slate-50"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setActiveModalApproval(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-300 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg shadow-sm text-white disabled:opacity-50 flex items-center gap-1.5 ${
                    modalAction === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {isSubmitting ? (
                    <span>Processing...</span>
                  ) : (
                    modalAction === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect, useCallback } from 'react';
import { Quotation, PurchaseRequest } from '../../types';
import { useProcurement } from '../../context/ProcurementContext';
import { quotationService } from '../../services/apiServices';
import { QuotationComparisonResponseDto, QuotationDto } from '../../types/backend';
import {
  X,
  Award,
  CheckCircle,
  Truck,
  Shield,
  CreditCard,
  ArrowRight,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface Props {
  pr: PurchaseRequest | null;
  quotations: Quotation[];
  isOpen: boolean;
  onClose: () => void;
}

export const QuotationComparisonModal: React.FC<Props> = ({
  pr,
  quotations,
  isOpen,
  onClose,
}) => {
  const { selectQuotation, fetchQuotations, currentUser } = useProcurement();
  const [comparisonData, setComparisonData] = useState<QuotationComparisonResponseDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSelecting, setIsSelecting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isAuthorized = currentUser.role === 'PROCUREMENT_OFFICER' || currentUser.role === 'ADMIN';

  const loadComparison = useCallback(async (prId: string | number) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await quotationService.compare(prId);
      setComparisonData(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load quotation comparison data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && pr?.id) {
      setSuccessMessage(null);
      setError(null);
      loadComparison(pr.id);
    } else {
      setComparisonData(null);
    }
  }, [isOpen, pr?.id, loadComparison]);

  if (!isOpen || !pr) return null;

  // Use comparison data quotes if loaded, otherwise fallback to context quotations for this PR
  const displayQuotes: QuotationDto[] = comparisonData?.quotations?.length
    ? comparisonData.quotations
    : quotations.filter((q) => q.purchaseRequestId === pr.id);

  // Determine lowest bid for visual comparison highlight
  const validPrices = displayQuotes
    .filter((q) => Number(q.totalAmount) > 0)
    .map((q) => Number(q.totalAmount));
  const lowestPrice = validPrices.length > 0 ? Math.min(...validPrices) : null;

  const handleSelectQuotation = async (quoteId: string | number) => {
    if (!isAuthorized) {
      setError('Quotation selection requires PROCUREMENT_OFFICER or ADMIN role.');
      return;
    }
    setError(null);
    setSuccessMessage(null);
    setIsSelecting(true);
    try {
      await selectQuotation(quoteId, pr.id);
      await loadComparison(pr.id);
      await fetchQuotations();
      setSuccessMessage('Quotation selected successfully.');
    } catch (err: any) {
      setError(err?.message || 'Failed to select quotation.');
    } finally {
      setIsSelecting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                <Award className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-slate-900">
                Supplier Quotation Comparison Matrix — Requisition {pr.requestNumber}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Multi-criteria vendor analysis: Evaluating unit costs, delivery SLA, warranty coverage, and supplier credibility.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadComparison(pr.id)}
                className="px-2 py-0.5 bg-rose-600 text-white rounded text-xs font-semibold hover:bg-rose-700"
              >
                Retry
              </button>
              <button onClick={() => setError(null)} className="text-rose-600 font-bold ml-1">✕</button>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 font-bold ml-2">✕</button>
          </div>
        )}

        {!isAuthorized && (
          <div className="mx-6 mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Quotation selection requires <strong>PROCUREMENT_OFFICER</strong> or <strong>ADMIN</strong> permissions (Current: <strong>{currentUser.role}</strong>).</span>
          </div>
        )}

        <div className="p-6 space-y-6">
          {/* Requisition Context Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <span className="text-slate-500">Requested Items: </span>
              <strong className="text-slate-900">
                {pr.items?.length
                  ? pr.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')
                  : 'Items detailed in requisition'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Target Budget Estimate: </span>
              <strong className="font-mono text-slate-900">
                ${(comparisonData?.estimatedTotalAmount ?? pr.estimatedTotal).toLocaleString()}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Requester: </span>
              <strong className="text-slate-900">{pr.requesterName}</strong>
            </div>
          </div>

          {/* Loading state */}
          {isLoading && (
            <div className="p-12 text-center text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span>Loading quotation comparison matrix from backend...</span>
            </div>
          )}

          {/* Empty state */}
          {!isLoading && displayQuotes.length === 0 && (
            <div className="p-12 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No supplier quotations submitted for this requisition yet.
            </div>
          )}

          {/* Side-by-Side Comparison Cards */}
          {!isLoading && displayQuotes.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {displayQuotes.map((quote) => {
                const totalAmt = Number(quote.totalAmount || 0);
                const isAccepted = quote.status === 'SELECTED' || quote.status === 'ACCEPTED';
                const isRejected = quote.status === 'REJECTED';
                const isLowest = lowestPrice !== null && totalAmt === lowestPrice;
                const supplierTitle = quote.supplierCompanyName || quote.supplierName || 'Supplier';

                return (
                  <div
                    key={quote.id}
                    className={`rounded-xl border p-5 flex flex-col justify-between transition-all relative ${
                      isAccepted
                        ? 'border-indigo-600 bg-indigo-50/30 ring-2 ring-indigo-500/20'
                        : isRejected
                        ? 'border-slate-200 bg-slate-50/50 opacity-75'
                        : isLowest
                        ? 'border-emerald-500 bg-emerald-50/20 ring-1 ring-emerald-400/40 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    {/* Top Badge */}
                    {isAccepted && (
                      <div className="absolute -top-3 left-4 bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-xs flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" />
                        <span>Selected Quotation</span>
                      </div>
                    )}
                    {!isAccepted && isLowest && (
                      <div className="absolute -top-3 left-4 bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-xs flex items-center gap-1">
                        <Award className="w-3 h-3" />
                        <span>Lowest Quoted Rate</span>
                      </div>
                    )}

                    <div className="space-y-4">
                      {/* Supplier Name & Bid # */}
                      <div>
                        <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between">
                          <span>{quote.quotationNumber}</span>
                          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.2 rounded ${
                            isAccepted
                              ? 'bg-indigo-100 text-indigo-800'
                              : isRejected
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {quote.status}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-1 leading-snug">
                          {supplierTitle}
                        </h4>
                      </div>

                      {/* Price Block */}
                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                        <div className="text-[11px] text-slate-500">Total Quoted Bid</div>
                        <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                          ${totalAmt.toLocaleString()}
                        </div>
                        {quote.items && quote.items.length > 0 && quote.items[0]?.unitPrice !== undefined && (
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            Unit Rate: ${Number(quote.items[0].unitPrice).toLocaleString()} / {quote.items[0].unit || 'unit'}
                          </div>
                        )}
                      </div>

                      {/* Multi-Criteria Comparison Attributes */}
                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-start gap-2">
                          <Truck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-500">Delivery Lead Time:</span>{' '}
                            <strong className="text-slate-900">
                              {quote.deliveryDays ? `${quote.deliveryDays} Business Days` : 'Standard Lead Time'}
                            </strong>
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-500">Warranty Coverage:</span>{' '}
                            <strong className="text-slate-900">{quote.warrantyPeriod || '12 Months Standard'}</strong>
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          <CreditCard className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-500">Payment Terms:</span>{' '}
                            <strong className="text-slate-900">{quote.paymentTerms || 'Net 30'}</strong>
                          </div>
                        </div>

                        {quote.notes && (
                          <div className="p-2.5 rounded bg-amber-50/60 border border-amber-200/60 text-[11px] text-amber-900">
                            <strong>Note:</strong> {quote.notes}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Award / Selection Action */}
                    <div className="pt-5 mt-4 border-t border-slate-100">
                      {isAccepted ? (
                        <div className="w-full text-center py-2 text-xs font-bold text-indigo-700 bg-indigo-100/60 rounded-lg flex items-center justify-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Selected Quotation</span>
                        </div>
                      ) : isRejected ? (
                        <div className="w-full text-center py-2 text-xs font-medium text-slate-400 bg-slate-100 rounded-lg">
                          Not Selected
                        </div>
                      ) : quote.status === 'DRAFT' ? (
                        <button
                          disabled
                          className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                          title="Only SUBMITTED quotations can be selected per procurement policy"
                        >
                          <span>Draft — Requires Submission</span>
                        </button>
                      ) : (
                        <button
                          disabled={!isAuthorized || isSelecting}
                          onClick={() => handleSelectQuotation(quote.id)}
                          className={`w-full py-2 px-3 text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-1.5 ${
                            !isAuthorized
                              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              : isLowest
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          <span>{isSelecting ? 'Selecting...' : 'Select This Quotation'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Vendor Evaluation Analysis Callout */}
          <div className="bg-slate-100 border border-slate-200 rounded-lg p-4 text-xs text-slate-700 leading-relaxed">
            <strong className="text-slate-900 font-semibold">Procurement Policy Notice:</strong>{' '}
            Quotation selection enforces organizational compliance. Selecting a quotation marks it as Selected and updates alternative bids for this purchase request to Rejected.
          </div>
        </div>
      </div>
    </div>
  );
};

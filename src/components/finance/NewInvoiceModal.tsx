import React, { useMemo, useState } from 'react';
import { useProcurement } from '../../context/ProcurementContext';
import { X, Receipt } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

// Backend rule: invoices can only be registered against POs that have received goods.
const INVOICEABLE_PO_STATUSES = ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'COMPLETED'];

interface LineState {
  quantity: number;
  unitPrice: number;
}

export const NewInvoiceModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { purchaseOrders, goodsReceipts, createInvoice, currentUser } = useProcurement();

  const invoiceablePOs = useMemo(
    () => purchaseOrders.filter((p) => INVOICEABLE_PO_STATUSES.includes(p.status)),
    [purchaseOrders]
  );

  const [selectedPOId, setSelectedPOId] = useState<string>('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate] = useState(new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]);
  const [lines, setLines] = useState<Record<string, LineState>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const po = invoiceablePOs.find((p) => p.id === selectedPOId) || invoiceablePOs[0];

  // Accepted quantity per PO line from goods receipts, used only as the suggested billing quantity.
  // The backend re-checks it (and quantities already billed) when it runs the three-way match.
  const acceptedByPoItem = useMemo(() => {
    const map = new Map<string, number>();
    goodsReceipts
      .filter((gr) => po && gr.purchaseOrderId === po.id)
      .forEach((gr) => gr.items.forEach((it) => {
        map.set(it.poItemId, (map.get(it.poItemId) || 0) + it.acceptedQuantity);
      }));
    return map;
  }, [goodsReceipts, po]);

  if (!isOpen) return null;

  const lineFor = (itemId: string, fallbackQty: number, fallbackPrice: number): LineState =>
    lines[itemId] ?? { quantity: fallbackQty, unitPrice: fallbackPrice };

  const updateLine = (itemId: string, patch: Partial<LineState>, base: LineState) =>
    setLines((prev) => ({ ...prev, [itemId]: { ...base, ...prev[itemId], ...patch } }));

  const billedItems = po
    ? po.items.map((it) => ({ item: it, line: lineFor(it.id, acceptedByPoItem.get(it.id) || 0, it.unitPrice) }))
    : [];
  const computedTotal = billedItems.reduce((sum, { line }) => sum + line.quantity * line.unitPrice, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!po) {
      setError('Select a purchase order that has received goods.');
      return;
    }
    if (currentUser.role !== 'FINANCE_OFFICER' && currentUser.role !== 'ADMIN') {
      setError('Invoice registration requires FINANCE_OFFICER or ADMIN role.');
      return;
    }
    if (!supplierInvoiceNumber.trim()) {
      setError("Enter the supplier's invoice number.");
      return;
    }
    const items = billedItems.filter(({ line }) => line.quantity > 0);
    if (items.length === 0) {
      setError('Bill at least one purchase order line (quantity greater than 0).');
      return;
    }
    const invalid = items.find(({ line }) => !Number.isInteger(line.quantity) || line.unitPrice < 0 || !Number.isFinite(line.unitPrice));
    if (invalid) {
      setError(`Invalid quantity or price for ${invalid.item.productName}.`);
      return;
    }

    setSubmitting(true);
    try {
      await createInvoice({
        purchaseOrderId: po.id,
        supplierInvoiceNumber: supplierInvoiceNumber.trim(),
        invoiceDate,
        dueDate,
        items: items.map(({ item, line }) => ({
          purchaseOrderItemId: item.id,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
        })),
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to register invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-slate-900 text-white rounded-lg">
              <Receipt className="w-4 h-4" />
            </span>
            <h3 className="text-base font-bold text-slate-900">
              Register Supplier Invoice
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Associate with Purchase Order
            </label>
            <select
              value={po?.id || ''}
              onChange={(e) => {
                setSelectedPOId(e.target.value);
                setLines({});
              }}
              className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              {invoiceablePOs.length === 0 && <option value="">No purchase orders with received goods</option>}
              {invoiceablePOs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.poNumber} — {p.supplierName} (${p.totalAmount.toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Supplier Invoice #
              </label>
              <input
                type="text"
                required
                value={supplierInvoiceNumber}
                onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                placeholder="As printed on the supplier's invoice"
                className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Invoice Issue Date
              </label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <span className="text-xs font-bold text-slate-900 uppercase">
              Billed Line Item Details
            </span>

            {billedItems.length === 0 && (
              <p className="text-[11px] text-slate-500">Select a purchase order to list its lines.</p>
            )}

            {billedItems.map(({ item, line }) => (
              <div key={item.id} className="space-y-1.5 pb-2 border-b border-slate-200 last:border-b-0 last:pb-0">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-800">{item.productName}</span>
                  <span>
                    Ordered {item.quantityOrdered} · Accepted {acceptedByPoItem.get(item.id) || 0} · PO ${item.unitPrice.toLocaleString()}/unit
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Quantity Billed on Invoice
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={line.quantity}
                      onChange={(e) => updateLine(item.id, { quantity: Math.max(0, parseInt(e.target.value, 10) || 0) }, line)}
                      className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Unit Price Charged ($)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) => updateLine(item.id, { unitPrice: Math.max(0, parseFloat(e.target.value) || 0) }, line)}
                      className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="flex justify-between items-center text-xs pt-1 border-t border-slate-200">
              <span className="text-slate-500">Computed Invoice Total:</span>
              <strong className="font-mono text-slate-900 text-sm">
                ${computedTotal.toLocaleString()}
              </strong>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !po}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Registering...' : 'Register & Run 3-Way Match'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

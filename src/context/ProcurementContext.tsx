import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  User,
  UserRole,
  Department,
  Product,
  Supplier,
  PurchaseRequest,
  Quotation,
  PurchaseOrder,
  GoodsReceipt,
  Invoice,
  Payment,
  InventoryTransaction,
  AuditLog,
  ApprovalRule,
  ThreeWayMatchResult,
  PaymentMethod,
} from '../types';
import { useAuth } from './AuthContext';
import {
  purchaseRequestService,
  departmentService,
  productService,
  supplierService,
  quotationService,
  purchaseOrderService,
  goodsReceiptService,
  invoiceService,
  paymentService,
  inventoryService,
  approvalService,
  auditLogService,
  dashboardService,
  reportsService,
} from '../services/apiServices';
import { DashboardSummaryDto, ReportsSummaryDto, ApprovalResponseDto, ThreeWayMatchDto } from '../types/backend';
import { ApiError } from '../services/apiClient';

interface ProcurementContextType {
  currentUser: User;
  users: User[];
  departments: Department[];
  approvalRules: ApprovalRule[];
  products: Product[];
  suppliers: Supplier[];
  purchaseRequests: PurchaseRequest[];
  pendingApprovals: ApprovalResponseDto[];
  quotations: Quotation[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  invoices: Invoice[];
  payments: Payment[];
  inventoryTransactions: InventoryTransaction[];
  auditLogs: AuditLog[];
  dashboardSummary: DashboardSummaryDto | null;
  reportsSummary: ReportsSummaryDto | null;
  
  // Navigation & State
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isLoading: boolean;
  apiError: string | null;
  moduleErrors: Record<string, string | null>;
  refreshAllData: () => Promise<void>;
  fetchModuleData: (moduleName: string) => Promise<void>;
  fetchPendingApprovals: () => Promise<void>;

  // Business Actions (Strict Backend Mutations)
  createPurchaseRequest: (data: {
    title?: string;
    departmentId: string | number;
    reason: string;
    items: { productId: string | number; quantity: number; estimatedUnitPrice: number }[];
    submitImmediately?: boolean;
  }) => Promise<PurchaseRequest>;
  submitPurchaseRequest: (prId: string | number) => Promise<PurchaseRequest>;
  
  approveApproval: (approvalId: string | number, comments?: string) => Promise<ApprovalResponseDto>;
  rejectApproval: (approvalId: string | number, comments: string) => Promise<ApprovalResponseDto>;
  approvePurchaseRequest: (prId: string | number, comments: string) => Promise<void>;
  rejectPurchaseRequest: (prId: string | number, comments: string) => Promise<void>;
  cancelPurchaseRequest: (prId: string | number) => Promise<void>;
  
  createQuotation: (data: {
    purchaseRequestId: string | number;
    supplierId: string | number;
    deliveryDays: number;
    warrantyPeriod: string;
    paymentTerms: string;
    notes?: string;
    items: { productId: string | number; quantity: number; unitPrice: number; discount: number; taxPercent: number }[];
  }) => Promise<Quotation>;

  selectQuotation: (quotationId: string | number, purchaseRequestId?: string | number) => Promise<Quotation>;
  fetchQuotations: () => Promise<void>;
  fetchPurchaseOrders: () => Promise<void>;
  createPurchaseOrder: (data: {
    quotationId: string | number;
    expectedDeliveryDate?: string;
    paymentTerms?: string;
    notes?: string;
  }) => Promise<PurchaseOrder>;
  submitPurchaseOrder: (id: string | number) => Promise<PurchaseOrder>;
  approvePurchaseOrder: (id: string | number) => Promise<PurchaseOrder>;
  sendPurchaseOrder: (id: string | number) => Promise<PurchaseOrder>;
  downloadPurchaseOrderPdf: (id: string | number) => Promise<void>;
  selectSupplierAndGeneratePO: (prId: string | number, quotationId: string | number) => Promise<PurchaseOrder>;

  processGoodsReceipt: (data: {
    purchaseOrderId: string | number;
    carrier: string;
    trackingNumber: string;
    notes: string;
    items: {
      poItemId?: string | number;
      productId: string | number;
      receivedQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity: number;
      rejectionReason?: string;
    }[];
  }) => Promise<GoodsReceipt>;

  createInvoice: (data: {
    purchaseOrderId: string | number;
    supplierInvoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    taxAmount?: number;
    items: { purchaseOrderItemId: string | number; quantity: number; unitPrice: number }[];
  }) => Promise<Invoice>;

  /** Returns the backend three-way match result for an invoice (cached; call loadThreeWayMatch to fetch). */
  evaluateThreeWayMatch: (invoiceId: string | number) => ThreeWayMatchResult;
  loadThreeWayMatch: (invoiceId: string | number) => Promise<void>;
  approveInvoice: (invoiceId: string | number) => Promise<Invoice>;

  processPayment: (data: {
    invoiceId: string | number;
    paymentMethod: PaymentMethod;
    transactionReference: string;
    /** Decimal string with at most 2 decimals, e.g. "250.00"; validated again by the backend. */
    amount: string;
  }) => Promise<Payment>;

  adjustStock: (data: {
    productId: string | number;
    quantity: number;
    type: 'RECEIPT' | 'ADJUSTMENT' | 'RETURN';
    remarks?: string;
  }) => Promise<InventoryTransaction>;

  loadDemoStep: (stepNumber: number) => void;
  currentDemoStep: number;
  setCurrentDemoStep: (step: number) => void;
}

const ProcurementContext = createContext<ProcurementContextType | undefined>(undefined);

export const ProcurementProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: authUser } = useAuth();

  // Role and identity strictly derived from authenticated backend session
  const currentUser: User = useMemo(() => (
    authUser
      ? {
          id: String(authUser.id),
          name: authUser.name,
          email: authUser.email,
          role: authUser.role as UserRole,
          departmentId: String(authUser.departmentId || '1'),
          departmentName: authUser.departmentName || 'General',
        }
      : {
          id: '0',
          name: 'Unauthenticated User',
          email: '',
          role: 'EMPLOYEE',
          departmentId: '1',
          departmentName: 'General',
        }
  ), [authUser]);

  // Real backend collections - NO in-memory mock fallback
  const [departments, setDepartments] = useState<Department[]>([]);
  const [approvalRules, setApprovalRules] = useState<ApprovalRule[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalResponseDto[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceipt[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [inventoryTransactions, setInventoryTransactions] = useState<InventoryTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummaryDto | null>(null);
  const [reportsSummary, setReportsSummary] = useState<ReportsSummaryDto | null>(null);
  // Backend three-way match results per invoice id (GET /api/invoices/{id}/match).
  const [matchResults, setMatchResults] = useState<Record<string, ThreeWayMatchResult>>({});

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [currentDemoStep, setCurrentDemoStep] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [moduleErrors, setModuleErrors] = useState<Record<string, string | null>>({});

  // Map backend InventoryTransactionResponse (balanceAfter, transactionDate, notes, referenceType/referenceId)
  // to the frontend InventoryTransaction shape. No fabricated values: missing data stays visibly empty.
  const mapBackendInventoryTx = useCallback((t: any): InventoryTransaction => ({
    id: String(t.id),
    productId: String(t.productId),
    productName: t.productName || '',
    transactionType: t.transactionType,
    quantity: Number(t.quantity ?? 0),
    stockAfter: Number(t.balanceAfter ?? t.stockAfter ?? 0),
    referenceType: t.referenceType || undefined,
    referenceNumber:
      t.referenceNumber ||
      (t.referenceType ? `${t.referenceType}${t.referenceId != null ? ` #${t.referenceId}` : ''}` : '—'),
    performedBy: t.performedBy || '—',
    timestamp: t.transactionDate || t.timestamp || t.createdAt || '',
  }), []);

  // Map backend ProductResponse + actual stock (GET /api/inventory) to the frontend Product shape.
  // Stock: a product without an inventory row has never been received, so 0 on hand is the true value.
  // Reorder level: the product's stored minimumStockLevel. The backend keeps no price, lead time or usage
  // history, so those stay 0 instead of plausible-looking invented numbers; valuation comes from the
  // backend reports summary (stock x latest committed PO price).
  const mapBackendProduct = useCallback((p: any, stockByProduct: Map<string, number>): Product => ({
    ...p,
    id: String(p.id),
    categoryId: p.categoryId,
    category: p.category || p.categoryName || '',
    unit: p.unit || '',
    defaultPrice: Number(p.defaultPrice ?? p.price ?? 0),
    currentStock: stockByProduct.get(String(p.id)) ?? 0,
    reorderLevel: Number(p.minimumStockLevel ?? p.reorderLevel ?? 0),
    leadTimeDays: Number(p.leadTimeDays ?? 0),
    averageMonthlyUsage: Number(p.averageMonthlyUsage ?? 0),
    active: p.active ?? true,
    isActive: p.active ?? true,
  }), []);

  const toStockMap = (rows: any[] | undefined | null): Map<string, number> =>
    new Map((rows || []).map((r: any) => [String(r.productId), Number(r.quantity ?? 0)]));

  // Map backend InvoiceResponse (purchaseOrderNumber, taxAmount, totalPrice, purchaseOrderItemId).
  const mapBackendInvoice = useCallback((inv: any): Invoice => ({
    ...inv,
    id: String(inv.id),
    supplierId: String(inv.supplierId ?? ''),
    supplierName: inv.supplierName || '',
    purchaseOrderId: String(inv.purchaseOrderId),
    poNumber: inv.purchaseOrderNumber || inv.poNumber || '',
    subtotal: Number(inv.subtotal ?? 0),
    tax: Number(inv.taxAmount ?? inv.tax ?? 0),
    totalAmount: Number(inv.totalAmount ?? 0),
    // Display only: balances are computed by the backend with BigDecimal.
    paidAmount: Number(inv.paidAmount ?? 0),
    outstandingAmount: Number(inv.outstandingAmount ?? inv.totalAmount ?? 0),
    mismatchReason: inv.mismatchReason || undefined,
    items: (inv.items || []).map((it: any) => ({
      ...it,
      id: String(it.id),
      purchaseOrderItemId: it.purchaseOrderItemId != null ? String(it.purchaseOrderItemId) : undefined,
      productId: String(it.productId),
      productName: it.productName || '',
      quantity: Number(it.quantity ?? 0),
      unitPrice: Number(it.unitPrice ?? 0),
      tax: 0,
      total: Number(it.totalPrice ?? it.total ?? 0),
    })),
  }), []);

  // Helper to map backend PurchaseRequest DTO to frontend PurchaseRequest
  const mapBackendPR = useCallback((pr: any): PurchaseRequest => ({
    id: String(pr.id),
    requestNumber: pr.requestNumber || `PR-${pr.id}`,
    requestedBy: String(pr.requestedById ?? pr.requestedBy ?? ''),
    requesterName: pr.requestedByName || pr.requesterName || 'Requester',
    departmentId: String(pr.departmentId),
    departmentName: pr.departmentName || 'General',
    title: pr.title || '',
    reason: pr.reason || '',
    estimatedTotal: Number(pr.totalAmount ?? pr.estimatedTotal ?? 0),
    status: pr.status,
    submittedAt: pr.createdAt || pr.submittedAt || new Date().toISOString(),
    createdAt: pr.createdAt || new Date().toISOString(),
    items: (pr.items || []).map((it: any) => ({
      id: String(it.id || `PRI-${Math.random()}`),
      productId: String(it.productId),
      productName: it.productName || 'Product Item',
      sku: it.productSku || it.sku || 'SKU-GEN',
      quantity: Number(it.quantity || 1),
      estimatedUnitPrice: Number(it.estimatedUnitPrice || 0),
      estimatedTotal: Number(it.estimatedTotal ?? (it.quantity * it.estimatedUnitPrice)),
    })),
    approvalHistory: (pr.approvalHistory || []).map((ah: any) => ({
      id: String(ah.id || `APP-${Math.random()}`),
      purchaseRequestId: String(pr.id),
      approverId: String(ah.approverId || ''),
      approverName: ah.approverName || 'Approver',
      action: ah.action,
      comments: ah.comments || '',
      approvedAt: ah.approvedAt || new Date().toISOString(),
    })),
  }), []);

  // Helper to map backend Quotation DTO to frontend Quotation
  const mapBackendQuotation = useCallback((q: any): Quotation => ({
    id: String(q.id),
    quotationNumber: q.quotationNumber || `QT-${q.id}`,
    purchaseRequestId: String(q.purchaseRequestId),
    supplierId: String(q.supplierId),
    supplierName: q.supplierCompanyName || q.supplierName || 'Supplier',
    quotationDate: q.quotationDate || new Date().toISOString().split('T')[0],
    validUntil: q.validUntil || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    subtotal: Number(q.subtotal ?? q.totalAmount ?? 0),
    tax: Number(q.tax ?? 0),
    discount: Number(q.discount ?? 0),
    totalAmount: Number(q.totalAmount ?? 0),
    deliveryDays: Number(q.deliveryDays ?? 5),
    warrantyPeriod: q.warrantyPeriod || '12 Months Standard',
    paymentTerms: q.paymentTerms || 'Net 30',
    status: q.status || 'DRAFT',
    notes: q.notes || '',
    items: (q.items || []).map((it: any, idx: number) => ({
      id: String(it.id || `QTI-${q.id}-${idx}`),
      productId: String(it.productId),
      productName: it.productName || 'Quoted Product',
      quantity: Number(it.quantity || 1),
      unitPrice: Number(it.unitPrice || 0),
      taxPercent: Number(it.taxPercent || 0),
      discount: Number(it.discount || 0),
      total: Number(it.totalPrice ?? it.total ?? ((it.quantity || 1) * (it.unitPrice || 0))),
    })),
  }), []);

  // Helper to map backend PurchaseOrder DTO to frontend PurchaseOrder
  const mapBackendPO = useCallback((po: any): PurchaseOrder => ({
    id: String(po.id),
    poNumber: po.poNumber || `PO-${po.id}`,
    purchaseRequestId: String(po.purchaseRequestId),
    supplierId: String(po.supplierId),
    supplierName: po.supplierName || 'Supplier',
    quotationId: po.quotationId ? String(po.quotationId) : undefined,
    createdBy: String(po.createdBy || ''),
    creatorName: po.creatorName || 'Procurement Officer',
    orderDate: po.orderDate || new Date().toISOString().split('T')[0],
    expectedDeliveryDate: po.expectedDeliveryDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
    subtotal: Number(po.subtotal ?? po.totalAmount ?? 0),
    tax: Number(po.tax ?? 0),
    totalAmount: Number(po.totalAmount ?? 0),
    paymentTerms: po.paymentTerms || 'Net 30',
    status: po.status || 'DRAFT',
    notes: po.notes || '',
    items: (po.items || []).map((it: any, idx: number) => ({
      id: String(it.id || `POI-${po.id}-${idx}`),
      productId: String(it.productId),
      productName: it.productName || 'Product Item',
      sku: it.productSku || it.sku || 'SKU-GEN',
      quantityOrdered: Number(it.quantityOrdered ?? it.quantity ?? 1),
      quantityReceived: Number(it.quantityReceived ?? 0),
      unitPrice: Number(it.unitPrice || 0),
      total: Number(it.totalPrice ?? it.total ?? ((it.quantityOrdered || it.quantity || 1) * (it.unitPrice || 0))),
    })),
  }), []);

  // Helper to map backend GoodsReceipt DTO to frontend GoodsReceipt
  const mapBackendGRN = useCallback((gr: any): GoodsReceipt => ({
    id: String(gr.id),
    receiptNumber: gr.receiptNumber || `GRN-${gr.id}`,
    purchaseOrderId: String(gr.purchaseOrderId),
    poNumber: gr.purchaseOrderNumber || gr.poNumber || `PO-${gr.purchaseOrderId}`,
    receivedBy: String(gr.receivedByUserId || gr.receivedBy || ''),
    receiverName: gr.receivedByUserName || gr.receiverName || 'Warehouse Inspector',
    receiptDate: gr.receivedDate || gr.receiptDate || new Date().toISOString(),
    notes: gr.notes || '',
    carrier: gr.carrier || 'Logistics Freight',
    trackingNumber: gr.trackingNumber || 'TRK-VERIFIED',
    items: (gr.items || []).map((it: any, idx: number) => ({
      id: String(it.id || `GRI-${gr.id}-${idx}`),
      poItemId: String(it.purchaseOrderItemId || it.poItemId || ''),
      productId: String(it.productId),
      productName: it.productName || 'Received Product',
      receivedQuantity: Number(it.receivedQuantity || 0),
      acceptedQuantity: Number(it.acceptedQuantity || 0),
      rejectedQuantity: Number(it.rejectedQuantity || 0),
      rejectionReason: it.remarks || it.rejectionReason || '',
    })),
  }), []);

  // Fetch real data from all backend endpoints
  const refreshAllData = useCallback(async () => {
    setIsLoading(true);
    setApiError(null);
    const newErrors: Record<string, string | null> = {};

    try {
      const results = await Promise.allSettled([
        departmentService.getAll(),
        productService.getAll(),
        supplierService.getAll(),
        purchaseRequestService.getAll(),
        quotationService.getAll(),
        purchaseOrderService.getAll(),
        goodsReceiptService.getAll(),
        invoiceService.getAll(),
        paymentService.getAll(),
        inventoryService.getTransactions(),
        approvalService.getRules(),
        dashboardService.getSummary(),
        reportsService.getSummary(),
        auditLogService.getAll(),
        inventoryService.getAll(),
      ]);

      const [
        deptRes,
        prodRes,
        supRes,
        prRes,
        quoteRes,
        poRes,
        grRes,
        invRes,
        payRes,
        transRes,
        rulesRes,
        dashRes,
        repRes,
        auditRes,
        stockRes,
      ] = results;
      const stockByProduct = toStockMap(stockRes.status === 'fulfilled' ? (stockRes.value as any[]) : []);
      if (stockRes.status === 'rejected') {
        newErrors['inventory'] = (stockRes.reason as ApiError)?.message || 'Failed to load inventory stock';
      }

      if (deptRes.status === 'fulfilled' && Array.isArray(deptRes.value)) {
        setDepartments(deptRes.value.map((d: any) => ({
          ...d,
          id: String(d.id),
          code: d.code || `DEPT-${String(d.id).padStart(3, '0')}`,
          description: d.description || '',
          budget: d.budget ?? 0,
          managerId: d.managerId ? String(d.managerId) : undefined,
          active: d.active ?? true,
        })));
      } else if (deptRes.status === 'rejected') {
        newErrors['departments'] = (deptRes.reason as ApiError)?.message || 'Failed to load departments';
      }

      if (prodRes.status === 'fulfilled' && Array.isArray(prodRes.value)) {
        setProducts(prodRes.value.map((p: any) => mapBackendProduct(p, stockByProduct)));
      } else if (prodRes.status === 'rejected') {
        newErrors['products'] = (prodRes.reason as ApiError)?.message || 'Failed to load products';
      }

      if (supRes.status === 'fulfilled' && Array.isArray(supRes.value)) {
        setSuppliers(
          supRes.value.map((s: any) => ({
            ...s,
            id: String(s.id),
            companyName: s.companyName,
            contactPerson: s.contactPerson || '',
            email: s.email || '',
            phone: s.phone || '',
            address: s.address || '',
            gstNumber: s.taxIdentifier || s.gstNumber || '',
            paymentTerms: s.paymentTerms || 'Net 30',
            // The backend stores no supplier rating; 0 means "not rated" (never an invented score).
            rating: typeof s.rating === 'number' ? s.rating : 0,
            active: s.active ?? true,
            isActive: s.active ?? true,
          }))
        );
      } else if (supRes.status === 'rejected') {
        newErrors['suppliers'] = (supRes.reason as ApiError)?.message || 'Failed to load suppliers';
      }

      if (prRes.status === 'fulfilled' && Array.isArray(prRes.value)) {
        setPurchaseRequests(prRes.value.map(mapBackendPR));
      } else if (prRes.status === 'rejected') {
        newErrors['purchaseRequests'] = (prRes.reason as ApiError)?.message || 'Failed to load purchase requests';
      }

      if (quoteRes.status === 'fulfilled' && Array.isArray(quoteRes.value)) {
        setQuotations(quoteRes.value.map(mapBackendQuotation));
      } else if (quoteRes.status === 'rejected') {
        newErrors['quotations'] = (quoteRes.reason as ApiError)?.message || 'Failed to load quotations';
      }

      if (poRes.status === 'fulfilled' && Array.isArray(poRes.value)) {
        setPurchaseOrders(poRes.value.map(mapBackendPO));
      } else if (poRes.status === 'rejected') {
        newErrors['purchaseOrders'] = (poRes.reason as ApiError)?.message || 'Failed to load purchase orders';
      }

      if (grRes.status === 'fulfilled' && Array.isArray(grRes.value)) {
        setGoodsReceipts(grRes.value.map(mapBackendGRN));
      } else if (grRes.status === 'rejected') {
        newErrors['goodsReceipts'] = (grRes.reason as ApiError)?.message || 'Failed to load goods receipts';
      }

      if (invRes.status === 'fulfilled' && Array.isArray(invRes.value)) {
        setInvoices(invRes.value.map(mapBackendInvoice));
      } else if (invRes.status === 'rejected') {
        newErrors['invoices'] = (invRes.reason as ApiError)?.message || 'Failed to load invoices';
      }

      if (payRes.status === 'fulfilled' && Array.isArray(payRes.value)) {
        setPayments(
          payRes.value.map((p: any) => ({
            ...p,
            id: String(p.id),
            invoiceId: String(p.invoiceId),
          }))
        );
      } else if (payRes.status === 'rejected') {
        newErrors['payments'] = (payRes.reason as ApiError)?.message || 'Failed to load payments';
      }

      if (transRes.status === 'fulfilled' && Array.isArray(transRes.value)) {
        setInventoryTransactions(
          transRes.value.map(mapBackendInventoryTx)
        );
      } else if (transRes.status === 'rejected') {
        newErrors['inventory'] = (transRes.reason as ApiError)?.message || 'Failed to load inventory transactions';
      }

      if (rulesRes.status === 'fulfilled' && Array.isArray(rulesRes.value)) {
        setApprovalRules(
          rulesRes.value.map((r: any) => {
            const min = Number(r.minimumAmount ?? r.minAmount ?? 0);
            const max = Number(r.maximumAmount ?? r.maxAmount ?? 0);
            const level = r.approvalLevel ?? (r.requiredRole === 'MANAGER' ? 1 : r.requiredRole === 'FINANCE_OFFICER' ? 2 : 3);
            return {
              id: String(r.id),
              approvalLevel: level,
              minAmount: min,
              maxAmount: max,
              requiredRole: r.requiredRole as UserRole,
              description:
                r.description ||
                `Requires ${r.requiredRole} authorization for requisitions between $${min.toLocaleString()} and ${
                  max >= 10000000 ? 'Unlimited' : `$${max.toLocaleString()}`
                }.`,
              active: r.active ?? true,
              isActive: r.active ?? true,
            };
          })
        );
      } else if (rulesRes.status === 'rejected') {
        newErrors['rules'] = (rulesRes.reason as ApiError)?.message || 'Failed to load approval rules';
      }

      if (dashRes.status === 'fulfilled' && dashRes.value) {
        setDashboardSummary(dashRes.value);
      } else if (dashRes.status === 'rejected') {
        newErrors['dashboard'] = (dashRes.reason as ApiError)?.message || 'Failed to load dashboard summary';
      }

      if (repRes.status === 'fulfilled' && repRes.value) {
        setReportsSummary(repRes.value);
      }

      if (auditRes.status === 'fulfilled' && Array.isArray(auditRes.value)) {
        setAuditLogs(
          auditRes.value.map((a: any) => ({
            ...a,
            id: String(a.id),
            // Both values come from the backend: the role recorded with the event (or, for older events,
            // the actor's current role, flagged by userRoleSource) and the entity's document number.
            userRole: (a.userRole ?? '') as UserRole,
            userRoleSource: a.userRoleSource ?? undefined,
            entityId: String(a.entityId ?? ''),
            entityReference: a.entityReference ?? '',
          }))
        );
      } else if (auditRes.status === 'rejected') {
        newErrors['audit'] = (auditRes.reason as ApiError)?.message || 'Failed to load audit logs';
      }

      // Any role may be configured on an approval rule; the backend returns only what this user may decide.
      {
        try {
          const pending = await approvalService.getPending();
          setPendingApprovals(Array.isArray(pending) ? pending : []);
          newErrors['approvals'] = null;
        } catch (apprErr: any) {
          if (apprErr?.status === 403) {
            newErrors['approvals'] = 'Access denied by the approval service.';
          } else if (apprErr?.status === 401) {
            newErrors['approvals'] = 'Authentication required. Please sign in again.';
          } else {
            newErrors['approvals'] = apprErr?.message || 'Failed to load pending approvals';
          }
        }
      }

      // Check if backend was completely unreachable
      const rejectedCount = results.filter((r) => r.status === 'rejected').length;
      if (rejectedCount === results.length) {
        const firstError = (results[0] as PromiseRejectedResult).reason as ApiError;
        setApiError(
          firstError?.message ||
          'Unable to connect to Spring Boot backend at http://localhost:8080. Please ensure the backend server is running.'
        );
      }

      setModuleErrors(newErrors);
    } catch (err: any) {
      setApiError(err?.message || 'Error communicating with backend API.');
    } finally {
      setIsLoading(false);
    }
  }, [currentUser.role]);

  const fetchPendingApprovals = useCallback(async () => {
    if (!currentUser) {
      setPendingApprovals([]);
      return;
    }
    try {
      const data = await approvalService.getPending();
      setPendingApprovals(Array.isArray(data) ? data : []);
      setModuleErrors((prev) => ({ ...prev, approvals: null }));
    } catch (err: any) {
      let msg = err?.message || 'Failed to load pending approvals';
      if (err?.status === 403) {
        msg = 'Access denied by the approval service.';
      } else if (err?.status === 401) {
        msg = 'Authentication required. Please sign in again.';
      }
      setModuleErrors((prev) => ({ ...prev, approvals: msg }));
    }
  }, [currentUser.role]);

  const fetchQuotations = useCallback(async () => {
    try {
      const data = await quotationService.getAll();
      setQuotations(data.map(mapBackendQuotation));
      setModuleErrors((prev) => ({ ...prev, quotations: null }));
    } catch (err: any) {
      setModuleErrors((prev) => ({ ...prev, quotations: err?.message || 'Failed to load quotations' }));
    }
  }, [mapBackendQuotation]);

  const fetchModuleData = async (moduleName: string) => {
    switch (moduleName) {
      case 'approvals':
        await fetchPendingApprovals();
        break;
      case 'quotations':
        await fetchQuotations();
        break;
      case 'purchaseRequests':
        try {
          const data = await purchaseRequestService.getAll();
          setPurchaseRequests(data.map(mapBackendPR));
          setModuleErrors((prev) => ({ ...prev, purchaseRequests: null }));
        } catch (err: any) {
          setModuleErrors((prev) => ({ ...prev, purchaseRequests: err?.message || 'Failed to load purchase requests' }));
        }
        break;
      case 'purchaseOrders':
        try {
          const data = await purchaseOrderService.getAll();
          setPurchaseOrders(data.map(mapBackendPO));
          setModuleErrors((prev) => ({ ...prev, purchaseOrders: null }));
        } catch (err: any) {
          setModuleErrors((prev) => ({ ...prev, purchaseOrders: err?.message || 'Failed to load purchase orders' }));
        }
        break;
      case 'goodsReceipts':
        try {
          const data = await goodsReceiptService.getAll();
          setGoodsReceipts(data.map(mapBackendGRN));
          setModuleErrors((prev) => ({ ...prev, goodsReceipts: null }));
        } catch (err: any) {
          setModuleErrors((prev) => ({ ...prev, goodsReceipts: err?.message || 'Failed to load goods receipts' }));
        }
        break;
      case 'invoices':
        try {
          const data = await invoiceService.getAll();
          setInvoices(data.map(mapBackendInvoice));
          setMatchResults({});
          setModuleErrors((prev) => ({ ...prev, invoices: null }));
        } catch (err: any) {
          setModuleErrors((prev) => ({ ...prev, invoices: err?.message || 'Failed to load invoices' }));
        }
        break;
      default:
        await refreshAllData();
        break;
    }
  };

  useEffect(() => {
    if (authUser) {
      refreshAllData();
    }
  }, [authUser, refreshAllData]);

  // 1. Create Purchase Request (Strict Backend Mutation)
  const createPurchaseRequest = async (data: {
    title?: string;
    departmentId: string | number;
    reason: string;
    items: { productId: string | number; quantity: number; estimatedUnitPrice: number }[];
    submitImmediately?: boolean;
  }): Promise<PurchaseRequest> => {
    if (!data.items || data.items.length === 0) {
      throw new Error('A purchase request must contain at least one item.');
    }

    const defaultTitle =
      data.title?.trim() ||
      data.reason?.trim().slice(0, 80) ||
      'Procurement Requisition';

    // Call real backend endpoint POST /api/purchase-requests
    let backendDto = await purchaseRequestService.create({
      title: defaultTitle,
      departmentId: data.departmentId,
      reason: data.reason,
      items: data.items,
    });

    if (!backendDto || !backendDto.id) {
      throw new Error('Backend failed to return created Purchase Request.');
    }

    // If submitImmediately requested (defaults to true), submit it to transition from DRAFT to PENDING_APPROVAL
    if (data.submitImmediately !== false) {
      try {
        const submittedDto = await purchaseRequestService.submit(backendDto.id);
        if (submittedDto && submittedDto.id) {
          backendDto = submittedDto;
        }
      } catch (submitErr: any) {
        console.warn('Auto-submit error, request remains in DRAFT:', submitErr.message);
      }
    }

    const formattedPR = mapBackendPR(backendDto);
    setPurchaseRequests((prev) => [formattedPR, ...prev.filter((p) => p.id !== formattedPR.id)]);
    return formattedPR;
  };

  // 2. Approve PR (Strict Backend Mutation POST /api/approvals/{id}/approve)
  const approveApproval = async (approvalId: string | number, comments?: string): Promise<ApprovalResponseDto> => {
    const updated = await approvalService.approve(approvalId, comments);
    await fetchPendingApprovals();
    try {
      const prs = await purchaseRequestService.getAll();
      setPurchaseRequests(prs.map(mapBackendPR));
    } catch (e) {
      console.warn('Failed to refresh purchase requests after approval:', e);
    }
    return updated;
  };

  // 3. Reject PR (Strict Backend Mutation POST /api/approvals/{id}/reject)
  const rejectApproval = async (approvalId: string | number, comments: string): Promise<ApprovalResponseDto> => {
    if (!comments || !comments.trim()) {
      throw new Error('A rejection reason is strictly required.');
    }
    const updated = await approvalService.reject(approvalId, comments.trim());
    await fetchPendingApprovals();
    try {
      const prs = await purchaseRequestService.getAll();
      setPurchaseRequests(prs.map(mapBackendPR));
    } catch (e) {
      console.warn('Failed to refresh purchase requests after rejection:', e);
    }
    return updated;
  };

  // Legacy compatibility wrappers
  const approvePurchaseRequest = async (id: string | number, comments: string) => {
    const match = pendingApprovals.find(
      (a) => String(a.purchaseRequestId) === String(id) || String(a.id) === String(id)
    );
    const targetId = match ? match.id : id;
    await approveApproval(targetId, comments);
  };

  const rejectPurchaseRequest = async (id: string | number, comments: string) => {
    const match = pendingApprovals.find(
      (a) => String(a.purchaseRequestId) === String(id) || String(a.id) === String(id)
    );
    const targetId = match ? match.id : id;
    await rejectApproval(targetId, comments);
  };

  // 4. Submit PR
  const submitPurchaseRequest = async (prId: string | number): Promise<PurchaseRequest> => {
    const updatedDto = await purchaseRequestService.submit(prId);
    const formattedPR = mapBackendPR(updatedDto);
    setPurchaseRequests((prev) =>
      prev.map((p) => (p.id === String(prId) ? formattedPR : p))
    );
    return formattedPR;
  };

  // 5. Cancel / Delete DRAFT PR
  const cancelPurchaseRequest = async (prId: string | number) => {
    await purchaseRequestService.delete(prId);
    setPurchaseRequests((prev) => prev.filter((p) => p.id !== String(prId)));
  };

  // 5. Create Quotation (Strict Backend Mutation)
  const createQuotation = async (data: {
    purchaseRequestId: string | number;
    supplierId: string | number;
    deliveryDays: number;
    warrantyPeriod: string;
    paymentTerms: string;
    notes?: string;
    items: { productId: string | number; quantity: number; unitPrice: number; discount: number; taxPercent: number }[];
  }): Promise<Quotation> => {
    const payload = {
      purchaseRequestId: Number(data.purchaseRequestId),
      supplierId: Number(data.supplierId),
      quotationDate: new Date().toISOString().split('T')[0],
      deliveryDays: Number(data.deliveryDays) || 5,
      paymentTerms: data.paymentTerms || 'Net 30',
      items: (data.items || []).map((it) => ({
        productId: Number(it.productId),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
      })),
    };

    const createdDto = await quotationService.create(payload);
    let finalDto = createdDto;
    try {
      finalDto = await quotationService.submit(createdDto.id);
    } catch (e) {
      console.warn('Auto-submit quotation after create failed:', e);
    }

    const newQuote: Quotation = mapBackendQuotation(finalDto);
    setQuotations((prev) => [newQuote, ...prev.filter((q) => q.id !== newQuote.id)]);
    return newQuote;
  };

  // 6. Select Quotation (Strict Backend Mutation)
  const selectQuotation = async (
    quotationId: string | number,
    purchaseRequestId?: string | number
  ): Promise<Quotation> => {
    if (currentUser.role !== 'PROCUREMENT_OFFICER' && currentUser.role !== 'ADMIN') {
      throw new Error('Selecting quotations requires PROCUREMENT_OFFICER or ADMIN role.');
    }

    const selectedDto = await quotationService.select(quotationId);
    const mapped = mapBackendQuotation(selectedDto);

    const targetPRId = String(mapped.purchaseRequestId || purchaseRequestId || '');
    setQuotations((prev) =>
      prev.map((q) => {
        if (q.id === String(quotationId)) {
          return { ...q, status: 'SELECTED' };
        }
        if (targetPRId && q.purchaseRequestId === targetPRId) {
          return { ...q, status: 'REJECTED' };
        }
        return q;
      })
    );

    return mapped;
  };

  // Fetch Purchase Orders from live backend
  const fetchPurchaseOrders = useCallback(async () => {
    try {
      const data = await purchaseOrderService.getAll();
      setPurchaseOrders(data.map(mapBackendPO));
      setModuleErrors((prev) => ({ ...prev, purchaseOrders: null }));
    } catch (err: any) {
      setModuleErrors((prev) => ({ ...prev, purchaseOrders: err?.message || 'Failed to load purchase orders' }));
    }
  }, [mapBackendPO]);

  // Create Purchase Order (Strict Backend Mutation POST /api/purchase-orders)
  const createPurchaseOrder = async (data: {
    quotationId: string | number;
    expectedDeliveryDate?: string;
    paymentTerms?: string;
    notes?: string;
  }): Promise<PurchaseOrder> => {
    if (currentUser.role !== 'PROCUREMENT_OFFICER' && currentUser.role !== 'ADMIN') {
      throw new Error('Creating purchase orders requires PROCUREMENT_OFFICER or ADMIN role.');
    }
    const createdDto = await purchaseOrderService.create({
      quotationId: Number(data.quotationId),
      expectedDeliveryDate: data.expectedDeliveryDate,
      paymentTerms: data.paymentTerms,
      notes: data.notes,
    });
    const newPO = mapBackendPO(createdDto);
    setPurchaseOrders((prev) => [newPO, ...prev.filter((p) => p.id !== newPO.id)]);
    return newPO;
  };

  // Submit Purchase Order (POST /api/purchase-orders/{id}/submit)
  const submitPurchaseOrder = async (id: string | number): Promise<PurchaseOrder> => {
    if (currentUser.role !== 'PROCUREMENT_OFFICER' && currentUser.role !== 'ADMIN') {
      throw new Error('Submitting purchase orders requires PROCUREMENT_OFFICER or ADMIN role.');
    }
    const updatedDto = await purchaseOrderService.submit(id);
    const mapped = mapBackendPO(updatedDto);
    setPurchaseOrders((prev) => prev.map((p) => (p.id === mapped.id ? mapped : p)));
    return mapped;
  };

  // Approve Purchase Order (POST /api/purchase-orders/{id}/approve)
  const approvePurchaseOrder = async (id: string | number): Promise<PurchaseOrder> => {
    if (currentUser.role !== 'MANAGER' && currentUser.role !== 'ADMIN') {
      throw new Error('Approving purchase orders requires MANAGER or ADMIN role.');
    }
    const updatedDto = await purchaseOrderService.approve(id);
    const mapped = mapBackendPO(updatedDto);
    setPurchaseOrders((prev) => prev.map((p) => (p.id === mapped.id ? mapped : p)));
    return mapped;
  };

  // Send Purchase Order to Supplier (POST /api/purchase-orders/{id}/send)
  const sendPurchaseOrder = async (id: string | number): Promise<PurchaseOrder> => {
    if (currentUser.role !== 'PROCUREMENT_OFFICER' && currentUser.role !== 'ADMIN') {
      throw new Error('Sending purchase orders requires PROCUREMENT_OFFICER or ADMIN role.');
    }
    const updatedDto = await purchaseOrderService.send(id);
    const mapped = mapBackendPO(updatedDto);
    setPurchaseOrders((prev) => prev.map((p) => (p.id === mapped.id ? mapped : p)));
    return mapped;
  };

  // Download PO PDF Document
  const downloadPurchaseOrderPdf = async (id: string | number) => {
    const pdfText = await purchaseOrderService.getPdfText(id);
    const blob = new Blob([pdfText], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PO-${id}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Select Supplier & Generate Purchase Order (Live Backend Integration)
  const selectSupplierAndGeneratePO = async (
    prId: string | number,
    quotationId: string | number
  ): Promise<PurchaseOrder> => {
    // 1. Mark quotation selected via live backend
    await selectQuotation(quotationId, prId);

    // 2. Call live backend endpoint POST /api/purchase-orders to create PO from selected quotation
    return createPurchaseOrder({ quotationId });
  };

  // 7. Process Goods Receipt / GRN (Strict Backend Mutation)
  const processGoodsReceipt = async (data: {
    purchaseOrderId: string | number;
    carrier: string;
    trackingNumber: string;
    notes: string;
    items: {
      poItemId?: string | number;
      productId: string | number;
      receivedQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity: number;
      rejectionReason?: string;
    }[];
  }): Promise<GoodsReceipt> => {
    const grDto = await goodsReceiptService.create(data);
    const formattedGR = mapBackendGRN(grDto);
    if (data.carrier) formattedGR.carrier = data.carrier;
    if (data.trackingNumber) formattedGR.trackingNumber = data.trackingNumber;

    setGoodsReceipts((prev) => [formattedGR, ...prev.filter((g) => g.id !== formattedGR.id)]);

    // Refresh affected purchase orders and inventory
    try {
      const [updatedPOs, updatedProducts, updatedTx, updatedStock] = await Promise.all([
        purchaseOrderService.getAll(),
        productService.getAll(),
        inventoryService.getTransactions(),
        inventoryService.getAll(),
      ]);
      setPurchaseOrders(updatedPOs.map(mapBackendPO));
      const stockByProduct = toStockMap(updatedStock);
      setProducts(updatedProducts.map((p: any) => mapBackendProduct(p, stockByProduct)));
      setInventoryTransactions(updatedTx.map(mapBackendInventoryTx));
      setMatchResults({});
    } catch {
      // Ignore background refetch failure
    }

    return formattedGR;
  };

  // 8. Create Invoice (Strict Backend Mutation). The backend creates the invoice from real PO line ids
  // and runs the authoritative three-way match; the returned status (MATCHED / MISMATCH) is shown as-is.
  const createInvoice = async (data: {
    purchaseOrderId: string | number;
    supplierInvoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    taxAmount?: number;
    items: { purchaseOrderItemId: string | number; quantity: number; unitPrice: number }[];
  }): Promise<Invoice> => {
    const invDto = await invoiceService.create({
      purchaseOrderId: Number(data.purchaseOrderId),
      supplierInvoiceNumber: data.supplierInvoiceNumber.trim(),
      invoiceDate: data.invoiceDate,
      dueDate: data.dueDate || undefined,
      taxAmount: data.taxAmount ?? 0,
      items: data.items.map((it) => ({
        purchaseOrderItemId: Number(it.purchaseOrderItemId),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
      })),
    });
    const formattedInv = mapBackendInvoice(invDto);
    setInvoices((prev) => [formattedInv, ...prev.filter((i) => i.id !== formattedInv.id)]);
    setMatchResults((prev) => {
      const next = { ...prev };
      delete next[formattedInv.id];
      return next;
    });
    return formattedInv;
  };

  // 9. Three-Way Matching: computed ONLY by the backend (GET /api/invoices/{id}/match), which also accounts
  // for quantities already billed on other invoices. The browser maps the result for display.

  const toMatchResult = (dto: ThreeWayMatchDto, inv: Invoice | undefined, po: PurchaseOrder | undefined): ThreeWayMatchResult => {
    const items = dto.itemResults || [];
    const sum = (f: (r: ThreeWayMatchDto['itemResults'][number]) => number) => items.reduce((a, r) => a + Number(f(r) || 0), 0);
    const discrepancies = items.filter((r) => r.mismatchDetails).map((r) => `${r.productName}: ${r.mismatchDetails}`);
    const qtyIssue = items.some((r) => !r.quantityMatched);
    const priceIssue = items.some((r) => !r.priceMatched);
    const receivedQty = sum((r) => r.acceptedGoodsReceiptQuantity);
    const status: ThreeWayMatchResult['status'] = dto.matched
      ? 'PERFECT_MATCH'
      : receivedQty === 0
        ? 'UNRECEIVED_GOODS'
        : qtyIssue
          ? 'QUANTITY_MISMATCH'
          : priceIssue ? 'PRICE_MISMATCH' : 'QUANTITY_MISMATCH';
    return {
      isMatch: dto.matched,
      status,
      summary: dto.matched
        ? `Backend three-way match verified against PO ${dto.purchaseOrderNumber} and accepted goods receipts.`
        : dto.mismatchReason || `Backend three-way match failed for PO ${dto.purchaseOrderNumber}.`,
      orderedQty: sum((r) => r.poOrderedQuantity),
      receivedQty,
      invoicedQty: sum((r) => r.invoicedQuantity),
      poUnitPrice: items.length === 1 ? Number(items[0].poUnitPrice) : 0,
      invoicedUnitPrice: items.length === 1 ? Number(items[0].invoicedUnitPrice) : 0,
      poTotal: po?.totalAmount ?? 0,
      invoicedTotal: inv?.totalAmount ?? 0,
      discrepancies,
      // Payment additionally requires the backend to have APPROVED the invoice.
      canPay: dto.matched && (inv?.status === 'APPROVED' || inv?.status === 'PARTIALLY_PAID'),
    };
  };

  const loadThreeWayMatch = useCallback(async (invoiceId: string | number) => {
    const id = String(invoiceId);
    try {
      const dto = await invoiceService.getMatch(id);
      setMatchResults((prev) => ({
        ...prev,
        [id]: toMatchResult(
          dto,
          invoices.find((i) => i.id === id),
          purchaseOrders.find((p) => p.id === String(dto.purchaseOrderId))
        ),
      }));
      setModuleErrors((prev) => ({ ...prev, threeWayMatch: null }));
    } catch (err: any) {
      setModuleErrors((prev) => ({ ...prev, threeWayMatch: err?.message || 'Failed to load three-way match' }));
    }
  }, [invoices, purchaseOrders]);

  const evaluateThreeWayMatch = (invoiceId: string | number): ThreeWayMatchResult => {
    const cached = matchResults[String(invoiceId)];
    if (cached) return cached;
    const inv = invoices.find((i) => i.id === String(invoiceId));
    return {
      isMatch: false,
      status: 'UNRECEIVED_GOODS',
      summary: moduleErrors['threeWayMatch'] || 'Loading three-way match result from the backend…',
      orderedQty: 0,
      receivedQty: 0,
      invoicedQty: inv ? inv.items.reduce((a, it) => a + it.quantity, 0) : 0,
      poUnitPrice: 0,
      invoicedUnitPrice: 0,
      poTotal: 0,
      invoicedTotal: inv?.totalAmount ?? 0,
      discrepancies: [],
      canPay: false,
    };
  };

  // Explicit finance approval of a MATCHED invoice (the backend re-checks the match before approving).
  const approveInvoice = async (invoiceId: string | number): Promise<Invoice> => {
    const dto = await invoiceService.approve(invoiceId);
    const updated = mapBackendInvoice(dto);
    setInvoices((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    setMatchResults((prev) => {
      const next = { ...prev };
      delete next[updated.id];
      return next;
    });
    return updated;
  };

  // 10. Process Payment (Strict Backend Mutation). Full or partial payment of an APPROVED / PARTIALLY_PAID
  // invoice, dated today. The backend validates eligibility, the outstanding balance, duplicate references
  // and the finance role, and computes the resulting invoice status.
  const processPayment = async (data: {
    invoiceId: string | number;
    paymentMethod: PaymentMethod;
    transactionReference: string;
    amount: string;
  }): Promise<Payment> => {
    const inv = invoices.find((i) => i.id === String(data.invoiceId));
    if (!inv) {
      throw new Error('Invoice not found. Refresh and try again.');
    }
    const payDto = await paymentService.process({
      invoiceId: inv.id,
      paymentMethod: data.paymentMethod,
      transactionReference: data.transactionReference.trim(),
      paymentDate: new Date().toISOString().split('T')[0],
      amount: data.amount,
    });
    const newPayment: Payment = {
      ...payDto,
      id: String(payDto.id),
      invoiceId: String(payDto.invoiceId),
      invoiceNumber: payDto.invoiceNumber || inv.invoiceNumber,
      referenceNumber: payDto.transactionReference || payDto.referenceNumber || '',
      status: payDto.status,
      processedBy: String(payDto.processedBy ?? ''),
      processorName: payDto.processorName || '',
    } as Payment;

    setPayments((prev) => [newPayment, ...prev]);

    // Reflect the invoice status the backend actually persisted.
    try {
      const fresh = await invoiceService.getById(inv.id);
      const mapped = mapBackendInvoice(fresh);
      setInvoices((prev) => prev.map((i) => (i.id === mapped.id ? mapped : i)));
    } catch {
      // Background refresh failure: leave the list as-is; the next refresh will reconcile it.
    }

    return newPayment;
  };

  // 11. Adjust Stock (Strict Backend Mutation): POST /api/inventory/{productId}/adjust.
  const adjustStock = async (data: {
    productId: string | number;
    quantity: number;
    type: 'RECEIPT' | 'ADJUSTMENT' | 'RETURN';
    remarks?: string;
  }): Promise<InventoryTransaction> => {
    const invDto = await inventoryService.adjustStock(data);
    setProducts((prev) =>
      prev.map((p) => (p.id === String(data.productId) ? { ...p, currentStock: Number(invDto.quantity) } : p))
    );
    // The ledger row is written by the backend; reload it rather than inventing one.
    const ledger = await inventoryService.getTransactions(data.productId);
    const mapped = ledger.map(mapBackendInventoryTx);
    setInventoryTransactions((prev) => [
      ...mapped,
      ...prev.filter((t) => t.productId !== String(data.productId)),
    ]);
    return mapped[0];
  };

  // Walkthrough navigation without fake role switching
  const loadDemoStep = (stepNumber: number) => {
    setCurrentDemoStep(stepNumber);
    switch (stepNumber) {
      case 1:
        setActiveTab('requests');
        break;
      case 2:
        setActiveTab('approvals');
        break;
      case 3:
        setActiveTab('quotations');
        break;
      case 4:
        setActiveTab('orders');
        break;
      case 5:
        setActiveTab('receiving');
        break;
      case 6:
      case 7:
        setActiveTab('finance');
        break;
      case 8:
        setActiveTab('inventory');
        break;
      default:
        setActiveTab('dashboard');
        break;
    }
  };

  return (
    <ProcurementContext.Provider
      value={{
        currentUser,
        users: [],
        departments,
        approvalRules,
        products,
        suppliers,
        purchaseRequests,
        pendingApprovals,
        quotations,
        purchaseOrders,
        goodsReceipts,
        invoices,
        payments,
        inventoryTransactions,
        auditLogs,
        dashboardSummary,
        reportsSummary,
        activeTab,
        setActiveTab,
        isLoading,
        apiError,
        moduleErrors,
        refreshAllData,
        fetchModuleData,
        fetchPendingApprovals,
        createPurchaseRequest,
        submitPurchaseRequest,
        approveApproval,
        rejectApproval,
        approvePurchaseRequest,
        rejectPurchaseRequest,
        cancelPurchaseRequest,
        createQuotation,
        selectQuotation,
        fetchQuotations,
        fetchPurchaseOrders,
        createPurchaseOrder,
        submitPurchaseOrder,
        approvePurchaseOrder,
        sendPurchaseOrder,
        downloadPurchaseOrderPdf,
        selectSupplierAndGeneratePO,
        processGoodsReceipt,
        createInvoice,
        evaluateThreeWayMatch,
        loadThreeWayMatch,
        approveInvoice,
        processPayment,
        adjustStock,
        loadDemoStep,
        currentDemoStep,
        setCurrentDemoStep,
      }}
    >
      {children}
    </ProcurementContext.Provider>
  );
};

export const useProcurement = () => {
  const context = useContext(ProcurementContext);
  if (!context) {
    throw new Error('useProcurement must be used within a ProcurementProvider');
  }
  return context;
};

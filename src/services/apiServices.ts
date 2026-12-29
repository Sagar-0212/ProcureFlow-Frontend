import { api, apiRequest, getAuthToken } from './apiClient';
import {
  AuthUser,
  UserResponse,
  LoginResponse,
  DepartmentDto,
  CategoryDto,
  ProductDto,
  SupplierDto,
  PurchaseRequestDto,
  ApprovalRuleDto,
  ApprovalActionDto,
  ApprovalResponseDto,
  QuotationDto,
  QuotationComparisonResponseDto,
  QuotationRequestDto,
  PurchaseOrderDto,
  GoodsReceiptDto,
  InvoiceDto,
  PaymentDto,
  InventoryTransactionDto,
  InventoryDto,
  CreateInvoiceRequestDto,
  ThreeWayMatchDto,
  AuditLogDto,
  DashboardSummaryDto,
  ReportsSummaryDto,
  PaymentMethod,
} from '../types/backend';

// 4. /api/auth
export const authService = {
  login: async (email: string, password?: string): Promise<LoginResponse> => {
    return api.post<LoginResponse>('/api/auth/login', { email, password });
  },
  /** Demo accounts: the backend creates a private in-memory database for this visitor. */
  demoLogin: async (email: string, password?: string): Promise<LoginResponse> => {
    return api.post<LoginResponse>('/api/demo/login', { email: email.trim().toLowerCase(), password });
  },
  /** Deletes the visitor's demo database. keepalive lets it finish even if the tab is closed right after. */
  demoLogout: async (): Promise<void> => {
    await apiRequest('/api/demo/logout', { method: 'POST', keepalive: true });
  },
  getCurrentUser: async (): Promise<UserResponse> => {
    return api.get<UserResponse>('/api/auth/me');
  },
  /** Always resolves with the same generic message whether or not the account exists. */
  forgotPassword: async (email: string): Promise<{ message: string }> => {
    return api.post<{ message: string }>('/api/auth/forgot-password', { email: email.trim() });
  },
  resetPassword: async (token: string, newPassword: string): Promise<{ message: string }> => {
    return api.post<{ message: string }>('/api/auth/reset-password', { token, newPassword });
  },
};

// 9. /api/departments
export const departmentService = {
  getAll: async (): Promise<DepartmentDto[]> => {
    return api.get<DepartmentDto[]>('/api/departments');
  },
  getById: async (id: string | number): Promise<DepartmentDto> => {
    return api.get<DepartmentDto>(`/api/departments/${id}`);
  },
  create: async (data: { name: string; description?: string; code?: string }): Promise<DepartmentDto> => {
    return api.post<DepartmentDto>('/api/departments', {
      name: data.name,
      description: data.description || (data.code ? `Cost Center: ${data.code}` : ''),
    });
  },
  update: async (id: string | number, data: { name: string; description?: string; code?: string }): Promise<DepartmentDto> => {
    return api.put<DepartmentDto>(`/api/departments/${id}`, {
      name: data.name,
      description: data.description || (data.code ? `Cost Center: ${data.code}` : ''),
    });
  },
  toggleActive: async (id: string | number): Promise<DepartmentDto> => {
    return api.patch<DepartmentDto>(`/api/departments/${id}/toggle-active`);
  },
  delete: async (id: string | number): Promise<void> => {
    await api.patch(`/api/departments/${id}/toggle-active`);
  },
};

// /api/categories
export const categoryService = {
  getAll: async (): Promise<CategoryDto[]> => {
    return api.get<CategoryDto[]>('/api/categories');
  },
  getById: async (id: string | number): Promise<CategoryDto> => {
    return api.get<CategoryDto>(`/api/categories/${id}`);
  },
  create: async (data: { name: string; description?: string }): Promise<CategoryDto> => {
    return api.post<CategoryDto>('/api/categories', {
      name: data.name,
      description: data.description || '',
    });
  },
  update: async (id: string | number, data: { name: string; description?: string }): Promise<CategoryDto> => {
    return api.put<CategoryDto>(`/api/categories/${id}`, {
      name: data.name,
      description: data.description || '',
    });
  },
  toggleActive: async (id: string | number): Promise<CategoryDto> => {
    return api.patch<CategoryDto>(`/api/categories/${id}/toggle-active`);
  },
};

// /api/products
const mapToProductUnit = (unitStr?: string): string => {
  const valid = ['PIECE', 'BOX', 'KILOGRAM', 'METER', 'SET', 'LICENSE', 'SERVICE', 'UNIT'];
  const u = (unitStr || 'PIECE').trim().toUpperCase();
  if (valid.includes(u)) return u;
  if (u.startsWith('BOX')) return 'BOX';
  if (u.startsWith('KG') || u.startsWith('KILO')) return 'KILOGRAM';
  if (u.startsWith('METER') || u === 'M') return 'METER';
  if (u.startsWith('SET')) return 'SET';
  if (u.startsWith('LIC')) return 'LICENSE';
  if (u.startsWith('SERV')) return 'SERVICE';
  if (u.startsWith('PIECE') || u.startsWith('PC')) return 'PIECE';
  return 'UNIT';
};

export const productService = {
  getAll: async (): Promise<ProductDto[]> => {
    return api.get<ProductDto[]>('/api/products');
  },
  getById: async (id: string | number): Promise<ProductDto> => {
    return api.get<ProductDto>(`/api/products/${id}`);
  },
  create: async (data: {
    sku: string;
    name: string;
    description?: string;
    categoryId?: string | number;
    unit?: string;
  }): Promise<ProductDto> => {
    return api.post<ProductDto>('/api/products', {
      sku: data.sku,
      name: data.name,
      description: data.description || '',
      categoryId: Number(data.categoryId) || 1,
      unit: mapToProductUnit(data.unit),
    });
  },
  update: async (
    id: string | number,
    data: {
      sku: string;
      name: string;
      description?: string;
      categoryId?: string | number;
      unit?: string;
    }
  ): Promise<ProductDto> => {
    return api.put<ProductDto>(`/api/products/${id}`, {
      sku: data.sku,
      name: data.name,
      description: data.description || '',
      categoryId: Number(data.categoryId) || 1,
      unit: mapToProductUnit(data.unit),
    });
  },
  toggleActive: async (id: string | number): Promise<ProductDto> => {
    return api.patch<ProductDto>(`/api/products/${id}/toggle-active`);
  },
  delete: async (id: string | number): Promise<void> => {
    await api.patch(`/api/products/${id}/toggle-active`);
  },
};

// /api/suppliers
export const supplierService = {
  getAll: async (): Promise<SupplierDto[]> => {
    return api.get<SupplierDto[]>('/api/suppliers');
  },
  getById: async (id: string | number): Promise<SupplierDto> => {
    return api.get<SupplierDto>(`/api/suppliers/${id}`);
  },
  create: async (data: {
    supplierCode?: string;
    companyName: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    taxIdentifier?: string;
    gstNumber?: string;
    paymentTerms?: string;
  }): Promise<SupplierDto> => {
    const code =
      data.supplierCode ||
      (data.companyName
        ? `SUP-${data.companyName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}-${Date.now().toString().slice(-4)}`
        : `SUP-${Date.now().toString().slice(-6)}`);

    return api.post<SupplierDto>('/api/suppliers', {
      supplierCode: code,
      companyName: data.companyName,
      contactPerson: data.contactPerson || '',
      email: data.email || '',
      phone: data.phone || '',
      address: data.address || '',
      taxIdentifier: data.taxIdentifier || data.gstNumber || 'TAX-NOT-SPECIFIED',
      paymentTerms: data.paymentTerms || 'Net 30',
    });
  },
  update: async (
    id: string | number,
    data: {
      supplierCode?: string;
      companyName: string;
      contactPerson?: string;
      email?: string;
      phone?: string;
      address?: string;
      taxIdentifier?: string;
      gstNumber?: string;
      paymentTerms?: string;
    }
  ): Promise<SupplierDto> => {
    const code = data.supplierCode || `SUP-${id}`;
    return api.put<SupplierDto>(`/api/suppliers/${id}`, {
      supplierCode: code,
      companyName: data.companyName,
      contactPerson: data.contactPerson || '',
      email: data.email || '',
      phone: data.phone || '',
      address: data.address || '',
      taxIdentifier: data.taxIdentifier || data.gstNumber || 'TAX-NOT-SPECIFIED',
      paymentTerms: data.paymentTerms || 'Net 30',
    });
  },
  toggleActive: async (id: string | number): Promise<SupplierDto> => {
    return api.patch<SupplierDto>(`/api/suppliers/${id}/toggle-active`);
  },
  delete: async (id: string | number): Promise<void> => {
    await api.patch(`/api/suppliers/${id}/toggle-active`);
  },
};

// 11. /api/purchase-requests
export const purchaseRequestService = {
  getAll: async (): Promise<PurchaseRequestDto[]> => {
    return api.get<PurchaseRequestDto[]>('/api/purchase-requests');
  },
  getById: async (id: string | number): Promise<PurchaseRequestDto> => {
    return api.get<PurchaseRequestDto>(`/api/purchase-requests/${id}`);
  },
  create: async (data: {
    title: string;
    departmentId: string | number;
    reason?: string;
    items: { productId: string | number; quantity: number; estimatedUnitPrice: number }[];
  }): Promise<PurchaseRequestDto> => {
    const payload = {
      title: data.title,
      reason: data.reason || '',
      departmentId: Number(data.departmentId),
      items: data.items.map((it) => ({
        productId: Number(it.productId),
        quantity: Number(it.quantity),
        estimatedUnitPrice: Number(it.estimatedUnitPrice),
      })),
    };
    return api.post<PurchaseRequestDto>('/api/purchase-requests', payload);
  },
  update: async (
    id: string | number,
    data: {
      title: string;
      departmentId: string | number;
      reason?: string;
      items: { productId: string | number; quantity: number; estimatedUnitPrice: number }[];
    }
  ): Promise<PurchaseRequestDto> => {
    const payload = {
      title: data.title,
      reason: data.reason || '',
      departmentId: Number(data.departmentId),
      items: data.items.map((it) => ({
        productId: Number(it.productId),
        quantity: Number(it.quantity),
        estimatedUnitPrice: Number(it.estimatedUnitPrice),
      })),
    };
    return api.put<PurchaseRequestDto>(`/api/purchase-requests/${id}`, payload);
  },
  submit: async (id: string | number): Promise<PurchaseRequestDto> => {
    return api.post<PurchaseRequestDto>(`/api/purchase-requests/${id}/submit`);
  },
  delete: async (id: string | number): Promise<void> => {
    return api.delete<void>(`/api/purchase-requests/${id}`);
  },
  cancel: async (id: string | number): Promise<PurchaseRequestDto | void> => {
    // Backend allows creator to delete DRAFT requests via DELETE /api/purchase-requests/{id}
    return api.delete<void>(`/api/purchase-requests/${id}`);
  },
};

// 12. /api/approval-rules & /api/approvals
export const approvalService = {
  getPending: async (): Promise<ApprovalResponseDto[]> => {
    return api.get<ApprovalResponseDto[]>('/api/approvals/pending');
  },
  getById: async (id: string | number): Promise<ApprovalResponseDto> => {
    return api.get<ApprovalResponseDto>(`/api/approvals/${id}`);
  },
  getRules: async (): Promise<ApprovalRuleDto[]> => {
    return api.get<ApprovalRuleDto[]>('/api/approval-rules');
  },
  approve: async (approvalId: string | number, comments?: string): Promise<ApprovalResponseDto> => {
    return api.post<ApprovalResponseDto>(`/api/approvals/${approvalId}/approve`, comments ? { comments } : {});
  },
  reject: async (approvalId: string | number, comments: string): Promise<ApprovalResponseDto> => {
    return api.post<ApprovalResponseDto>(`/api/approvals/${approvalId}/reject`, { comments });
  },
};

// 13. /api/quotations
export const quotationService = {
  getAll: async (purchaseRequestId?: string | number): Promise<QuotationDto[]> => {
    return api.get<QuotationDto[]>('/api/quotations', purchaseRequestId ? { purchaseRequestId } : undefined);
  },
  getById: async (id: string | number): Promise<QuotationDto> => {
    return api.get<QuotationDto>(`/api/quotations/${id}`);
  },
  compare: async (purchaseRequestId: string | number): Promise<QuotationComparisonResponseDto> => {
    return api.get<QuotationComparisonResponseDto>(`/api/quotations/compare/${purchaseRequestId}`);
  },
  create: async (data: QuotationRequestDto | Partial<QuotationDto>): Promise<QuotationDto> => {
    return api.post<QuotationDto>('/api/quotations', data);
  },
  submit: async (id: string | number): Promise<QuotationDto> => {
    return api.post<QuotationDto>(`/api/quotations/${id}/submit`);
  },
  select: async (id: string | number): Promise<QuotationDto> => {
    return api.post<QuotationDto>(`/api/quotations/${id}/select`);
  },
  selectSupplier: async (purchaseRequestId: string | number, quotationId: string | number): Promise<QuotationDto> => {
    return api.post<QuotationDto>(`/api/quotations/${quotationId}/select`);
  },
};

// 14. /api/purchase-orders
export const purchaseOrderService = {
  getAll: async (): Promise<PurchaseOrderDto[]> => {
    return api.get<PurchaseOrderDto[]>('/api/purchase-orders');
  },
  getById: async (id: string | number): Promise<PurchaseOrderDto> => {
    return api.get<PurchaseOrderDto>(`/api/purchase-orders/${id}`);
  },
  create: async (data: {
    quotationId: string | number;
    expectedDeliveryDate?: string;
    paymentTerms?: string;
    notes?: string;
    items?: any[];
  }): Promise<PurchaseOrderDto> => {
    const payload = {
      quotationId: Number(data.quotationId),
      expectedDeliveryDate: data.expectedDeliveryDate || undefined,
      paymentTerms: data.paymentTerms || undefined,
      notes: data.notes || undefined,
      items: data.items,
    };
    return api.post<PurchaseOrderDto>('/api/purchase-orders', payload);
  },
  update: async (
    id: string | number,
    data: {
      quotationId?: string | number;
      expectedDeliveryDate?: string;
      paymentTerms?: string;
      notes?: string;
      items?: any[];
    }
  ): Promise<PurchaseOrderDto> => {
    return api.put<PurchaseOrderDto>(`/api/purchase-orders/${id}`, data);
  },
  delete: async (id: string | number): Promise<void> => {
    return api.delete<void>(`/api/purchase-orders/${id}`);
  },
  submit: async (id: string | number): Promise<PurchaseOrderDto> => {
    return api.post<PurchaseOrderDto>(`/api/purchase-orders/${id}/submit`);
  },
  approve: async (id: string | number): Promise<PurchaseOrderDto> => {
    return api.post<PurchaseOrderDto>(`/api/purchase-orders/${id}/approve`);
  },
  send: async (id: string | number): Promise<PurchaseOrderDto> => {
    return api.post<PurchaseOrderDto>(`/api/purchase-orders/${id}/send`);
  },
  getPdfText: async (id: string | number): Promise<string> => {
    // Token comes from the API client (same storage key as every other request).
    const res = await fetch(`/api/purchase-orders/${id}/pdf`, {
      headers: {
        Authorization: `Bearer ${getAuthToken() || ''}`,
      },
    });
    if (!res.ok) {
      throw new Error(`Failed to download PO PDF (Status ${res.status})`);
    }
    return res.text();
  },
};

// 15. /api/goods-receipts
export const goodsReceiptService = {
  getAll: async (purchaseOrderId?: string | number): Promise<GoodsReceiptDto[]> => {
    return api.get<GoodsReceiptDto[]>('/api/goods-receipts', purchaseOrderId ? { purchaseOrderId } : undefined);
  },
  getById: async (id: string | number): Promise<GoodsReceiptDto> => {
    return api.get<GoodsReceiptDto>(`/api/goods-receipts/${id}`);
  },
  create: async (data: {
    purchaseOrderId: string | number;
    receivedDate?: string;
    carrier?: string;
    trackingNumber?: string;
    notes?: string;
    items: {
      poItemId?: string | number;
      purchaseOrderItemId?: string | number;
      productId: string | number;
      receivedQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity: number;
      rejectionReason?: string;
      remarks?: string;
    }[];
  }): Promise<GoodsReceiptDto> => {
    const payload = {
      purchaseOrderId: Number(data.purchaseOrderId),
      receivedDate: data.receivedDate || new Date().toISOString().split('T')[0],
      notes: data.notes || (data.carrier ? `Carrier: ${data.carrier}. Tracking: ${data.trackingNumber || 'N/A'}` : ''),
      items: data.items.map((it) => ({
        purchaseOrderItemId: Number(it.purchaseOrderItemId || it.poItemId),
        receivedQuantity: Number(it.receivedQuantity),
        acceptedQuantity: Number(it.acceptedQuantity),
        rejectedQuantity: Number(it.rejectedQuantity),
        remarks: it.remarks || it.rejectionReason || undefined,
      })),
    };
    return api.post<GoodsReceiptDto>('/api/goods-receipts', payload);
  },
};

// 16. /api/inventory
export const inventoryService = {
  /** Actual stock rows from PostgreSQL (InventoryResponse). Products without a row have never been received. */
  getAll: async (): Promise<InventoryDto[]> => {
    return api.get<InventoryDto[]>('/api/inventory');
  },
  getTransactions: async (productId?: string | number): Promise<InventoryTransactionDto[]> => {
    return api.get<InventoryTransactionDto[]>('/api/inventory/transactions', productId ? { productId } : undefined);
  },
  /**
   * POST /api/inventory/{productId}/adjust with InventoryAdjustmentRequest { quantityChange, notes }.
   * RETURN reduces stock; RECEIPT and ADJUSTMENT apply the signed quantity as entered.
   */
  adjustStock: async (data: {
    productId: string | number;
    quantity: number;
    type: 'RECEIPT' | 'ADJUSTMENT' | 'RETURN';
    remarks?: string;
  }): Promise<InventoryDto> => {
    const quantityChange = data.type === 'RETURN' ? -Math.abs(data.quantity) : data.quantity;
    return api.post<InventoryDto>(`/api/inventory/${data.productId}/adjust`, {
      quantityChange,
      notes: data.remarks || undefined,
    });
  },
};

// 17. /api/invoices
export const invoiceService = {
  getAll: async (purchaseOrderId?: string | number): Promise<InvoiceDto[]> => {
    return api.get<InvoiceDto[]>('/api/invoices', purchaseOrderId ? { purchaseOrderId } : undefined);
  },
  getById: async (id: string | number): Promise<InvoiceDto> => {
    return api.get<InvoiceDto>(`/api/invoices/${id}`);
  },
  /** POST /api/invoices — the backend creates the invoice and runs the authoritative three-way match. */
  create: async (data: CreateInvoiceRequestDto): Promise<InvoiceDto> => {
    return api.post<InvoiceDto>('/api/invoices', data);
  },
  verifyThreeWayMatch: async (id: string | number): Promise<InvoiceDto> => {
    return api.post<InvoiceDto>(`/api/invoices/${id}/verify`);
  },
  /** Backend three-way match details (PO vs accepted GRN vs invoice, including quantities already billed). */
  getMatch: async (id: string | number): Promise<ThreeWayMatchDto> => {
    return api.get<ThreeWayMatchDto>(`/api/invoices/${id}/match`);
  },
  approve: async (id: string | number): Promise<InvoiceDto> => {
    return api.post<InvoiceDto>(`/api/invoices/${id}/approve`);
  },
};

// 18. /api/payments
export const paymentService = {
  getAll: async (invoiceId?: string | number): Promise<PaymentDto[]> => {
    return api.get<PaymentDto[]>('/api/payments', invoiceId ? { invoiceId } : undefined);
  },
  /**
   * POST /api/payments with CreatePaymentRequest. The client never sends a status. The backend records a
   * COMPLETED payment for an APPROVED / PARTIALLY_PAID invoice when the amount does not exceed the
   * outstanding balance. The amount is sent as a decimal string so it reaches BigDecimal exactly.
   */
  process: async (data: {
    invoiceId: string | number;
    paymentMethod: PaymentMethod;
    transactionReference: string;
    paymentDate: string;
    amount: string;
    notes?: string;
  }): Promise<PaymentDto> => {
    return api.post<PaymentDto>('/api/payments', {
      invoiceId: Number(data.invoiceId),
      paymentMethod: data.paymentMethod,
      transactionReference: data.transactionReference,
      paymentDate: data.paymentDate,
      amount: data.amount,
      notes: data.notes || undefined,
    });
  },
};

// 10. /api/dashboard
export const dashboardService = {
  getSummary: async (): Promise<DashboardSummaryDto> => {
    return api.get<DashboardSummaryDto>('/api/dashboard/summary');
  },
};

// 19. /api/reports
export const reportsService = {
  getSummary: async (): Promise<ReportsSummaryDto> => {
    return api.get<ReportsSummaryDto>('/api/reports/summary');
  },
};

// 20. /api/audit-logs
export const auditLogService = {
  getAll: async (): Promise<AuditLogDto[]> => {
    return api.get<AuditLogDto[]>('/api/audit-logs');
  },
};

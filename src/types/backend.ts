// Backend API Configuration & Type Definitions

export type BackendRole =
  | 'ADMIN'
  | 'EMPLOYEE'
  | 'MANAGER'
  | 'PROCUREMENT_OFFICER'
  | 'FINANCE_OFFICER';

export interface UserResponse {
  id: number;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  role: BackendRole;
  departmentName?: string;
  active: boolean;
}

export interface AuthUser {
  id: string | number;
  employeeCode?: string;
  firstName?: string;
  lastName?: string;
  name: string;
  email: string;
  role: BackendRole;
  departmentId?: string | number;
  departmentName?: string;
  active?: boolean;
}

export interface LoginResponse {
  accessToken: string;
  tokenType?: string;
  expiresIn?: number;
  user: UserResponse;
}

// 6. Backend Status Enums
export type PurchaseRequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SENT_TO_SUPPLIER'
  | 'PARTIALLY_RECEIVED'
  | 'FULLY_RECEIVED'
  | 'COMPLETED'
  | 'CANCELLED';

export type InvoiceStatus =
  | 'PENDING_VERIFICATION'
  | 'MATCHED'
  | 'MISMATCH'
  | 'APPROVED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'REJECTED';

export type PaymentStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type PaymentMethod =
  | 'BANK_TRANSFER'
  | 'UPI'
  | 'CHEQUE'
  | 'CASH'
  | 'OTHER';

export type InventoryTransactionType =
  | 'RECEIPT'
  | 'ADJUSTMENT'
  | 'RETURN';

// DTOs
export interface DepartmentDto {
  id: string | number;
  name: string;
  code?: string;
  budget?: number;
  managerId?: string | number;
  managerName?: string;
  description?: string;
  active?: boolean;
}

export interface CategoryDto {
  id: string | number;
  name: string;
  description?: string;
  active?: boolean;
}

export interface ProductDto {
  id: string | number;
  categoryId?: string | number;
  categoryName?: string;
  category?: string;
  name: string;
  description?: string;
  sku: string;
  unit: string;
  defaultPrice?: number;
  price?: number;
  /** Not sent by the backend; stock comes from /api/inventory. */
  currentStock?: number;
  /** Not sent by the backend; see minimumStockLevel. */
  reorderLevel?: number;
  /** Reorder threshold stored on the product (ProductResponse.minimumStockLevel). */
  minimumStockLevel?: number;
  leadTimeDays?: number;
  averageMonthlyUsage?: number;
  isActive?: boolean;
  active?: boolean;
}

export interface SupplierDto {
  id: string | number;
  supplierCode?: string;
  companyName: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxIdentifier?: string;
  gstNumber?: string;
  paymentTerms?: string;
  rating?: number;
  isActive?: boolean;
  active?: boolean;
}

export interface PurchaseRequestItemDto {
  id?: string | number;
  productId: string | number;
  productSku?: string;
  productName?: string;
  sku?: string;
  unit?: string;
  quantity: number;
  estimatedUnitPrice: number;
  estimatedTotal?: number;
}

export type BackendApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ApprovalResponseDto {
  id: number;
  purchaseRequestId: number;
  purchaseRequestNumber: string;
  purchaseRequestTitle?: string;
  totalAmount: number;
  requestedByEmail?: string;
  requestedByName?: string;
  approverId?: number | null;
  approverName?: string | null;
  approverEmail?: string | null;
  status: BackendApprovalStatus;
  /** Role configured on the approval rule that matched the PR amount. */
  requiredRole?: BackendRole | null;
  /** Role the deciding user held at decision time. */
  approverRole?: BackendRole | null;
  /** True when an ADMIN decided an approval configured for another role. */
  adminOverride?: boolean;
  comments?: string | null;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalDecisionDto {
  comments?: string;
}

export interface ApprovalActionDto {
  id?: string | number;
  approverId?: string | number;
  approverName?: string;
  action: 'APPROVED' | 'REJECTED';
  comments: string;
  approvedAt?: string;
}

export interface PurchaseRequestDto {
  id: string | number;
  requestNumber: string;
  requestedById?: string | number;
  requestedByName?: string;
  requestedByEmail?: string;
  requestedBy?: string | number;
  requesterName?: string;
  departmentId: string | number;
  departmentName?: string;
  title?: string;
  reason?: string;
  totalAmount?: number;
  estimatedTotal?: number;
  status: PurchaseRequestStatus;
  submittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  items: PurchaseRequestItemDto[];
  approvalHistory?: ApprovalActionDto[];
}

export interface PurchaseRequestCreateDto {
  title: string;
  reason?: string;
  departmentId: number | string;
  items: {
    productId: number | string;
    quantity: number;
    estimatedUnitPrice: number;
  }[];
}

export interface ApprovalRuleDto {
  id: string | number;
  minAmount?: number;
  maxAmount?: number;
  minimumAmount?: number;
  maximumAmount?: number;
  requiredRole: BackendRole;
  approvalLevel?: number;
  description?: string;
  isActive?: boolean;
  active?: boolean;
}

export type BackendQuotationStatus = 'DRAFT' | 'SUBMITTED' | 'SELECTED' | 'REJECTED';

export interface QuotationItemDto {
  id?: string | number;
  productId: string | number;
  productSku?: string;
  productName?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  totalPrice?: number;
  taxPercent?: number;
  tax?: number;
  discount?: number;
  total?: number;
}

export interface QuotationDto {
  id: string | number;
  quotationNumber: string;
  purchaseRequestId: string | number;
  purchaseRequestNumber?: string;
  purchaseRequestTitle?: string;
  supplierId: string | number;
  supplierCode?: string;
  supplierCompanyName?: string;
  supplierName?: string;
  quotationDate: string;
  validUntil?: string | null;
  subtotal?: number;
  tax?: number;
  discount?: number;
  totalAmount: number;
  deliveryDays?: number | null;
  warrantyPeriod?: string;
  paymentTerms?: string | null;
  status: BackendQuotationStatus | 'PENDING' | 'ACCEPTED';
  items?: QuotationItemDto[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type QuotationResponseDto = QuotationDto;

export interface QuotationComparisonResponseDto {
  purchaseRequestId: number | string;
  purchaseRequestNumber: string;
  purchaseRequestTitle: string;
  estimatedTotalAmount: number;
  quotations: QuotationDto[];
}

export interface QuotationRequestDto {
  purchaseRequestId: number | string;
  supplierId: number | string;
  quotationDate: string;
  validUntil?: string;
  paymentTerms?: string;
  deliveryDays?: number;
  items: {
    productId: number | string;
    quantity: number;
    unitPrice: number;
  }[];
}

export interface PurchaseOrderItemDto {
  id?: string | number;
  productId: string | number;
  productName?: string;
  sku?: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitPrice: number;
  tax?: number;
  total: number;
}

export interface PurchaseOrderDto {
  id: string | number;
  poNumber: string;
  purchaseRequestId: string | number;
  supplierId: string | number;
  supplierName?: string;
  quotationId?: string | number;
  createdBy?: string | number;
  creatorName?: string;
  orderDate: string;
  expectedDeliveryDate?: string;
  subtotal: number;
  tax: number;
  totalAmount: number;
  paymentTerms: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItemDto[];
}

export interface GoodsReceiptItemDto {
  id?: string | number;
  poItemId?: string | number;
  productId: string | number;
  productName?: string;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  rejectionReason?: string;
}

export interface GoodsReceiptDto {
  id: string | number;
  receiptNumber: string;
  purchaseOrderId: string | number;
  poNumber?: string;
  receivedBy?: string | number;
  receiverName?: string;
  receiptDate: string;
  notes?: string;
  carrier?: string;
  trackingNumber?: string;
  items: GoodsReceiptItemDto[];
}

export interface InvoiceItemDto {
  id?: string | number;
  purchaseOrderItemId?: string | number;
  productId: string | number;
  productName?: string;
  productSku?: string;
  quantity: number;
  unitPrice: number;
  tax?: number;
  total?: number;
  totalPrice?: number;
}

/** Body of POST /api/invoices (CreateInvoiceRequest). */
export interface CreateInvoiceRequestDto {
  purchaseOrderId: number;
  supplierInvoiceNumber: string;
  invoiceDate: string;
  dueDate?: string;
  taxAmount?: number;
  notes?: string;
  items: { purchaseOrderItemId: number; quantity: number; unitPrice: number }[];
}

/** Response of GET /api/invoices/{id}/match (ThreeWayMatchResponse), computed by the backend. */
export interface ThreeWayMatchDto {
  invoiceId: number;
  invoiceNumber: string;
  purchaseOrderId: number;
  purchaseOrderNumber: string;
  matchStatus: InvoiceStatus;
  mismatchReason?: string | null;
  matched: boolean;
  itemResults: {
    invoiceItemId: number;
    purchaseOrderItemId: number;
    productName: string;
    poOrderedQuantity: number;
    acceptedGoodsReceiptQuantity: number;
    invoicedQuantity: number;
    poUnitPrice: number;
    invoicedUnitPrice: number;
    quantityMatched: boolean;
    priceMatched: boolean;
    mismatchDetails?: string | null;
  }[];
}

export interface InvoiceDto {
  id: string | number;
  invoiceNumber: string;
  supplierId: string | number;
  supplierName?: string;
  purchaseOrderId: string | number;
  poNumber?: string;
  purchaseOrderNumber?: string;
  supplierInvoiceNumber?: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  tax?: number;
  taxAmount?: number;
  totalAmount: number;
  /** Sum of COMPLETED payments, computed by the backend. */
  paidAmount?: number;
  /** totalAmount - paidAmount, computed by the backend. */
  outstandingAmount?: number;
  status: InvoiceStatus;
  items: InvoiceItemDto[];
  mismatchReason?: string;
}

export interface PaymentDto {
  id: string | number;
  invoiceId: string | number;
  invoiceNumber?: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  /** Backend field name. */
  transactionReference?: string;
  referenceNumber?: string;
  paymentNumber?: string;
  processedBy?: string | number;
  processorName?: string;
  status: PaymentStatus;
}

export interface InventoryTransactionDto {
  id: string | number;
  productId: string | number;
  productName?: string;
  transactionType: InventoryTransactionType;
  quantity: number;
  stockAfter?: number;
  /** Backend field name for the balance after the movement. */
  balanceAfter?: number;
  transactionDate?: string;
  notes?: string;
  referenceType?: string;
  referenceNumber?: string;
  performedBy?: string;
  timestamp?: string;
  remarks?: string;
}

/** Response of GET /api/inventory and POST /api/inventory/{productId}/adjust (InventoryResponse). */
export interface InventoryDto {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  productUnit?: string;
  quantity: number;
  lastUpdated?: string;
}

export interface AuditLogDto {
  id: string | number;
  timestamp: string;
  userId?: string | number;
  userName?: string;
  userRole?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  entityReference?: string;
  description: string;
}

export interface DashboardSummaryDto {
  totalPurchaseRequests: number;
  pendingApprovals: number;
  activePurchaseOrders: number;
  partialDeliveries: number;
  totalInvoices: number;
  mismatchedInvoices: number;
  verifiedInvoices: number;
  totalInventoryValuation: number;
  lowStockItemsCount: number;
  totalSpendYtd?: number;
}

export interface ReportSpendByDepartment {
  departmentName: string;
  totalSpent: number;
  requestCount: number;
}

export interface ReportSupplierPerformance {
  supplierName: string;
  totalOrders: number;
  totalSpend: number;
  onTimeDeliveryRate: number;
  rating: number;
}

export interface ReportInventoryStock {
  productName: string;
  sku: string;
  category: string;
  currentStock: number;
  reorderLevel: number;
  valuation: number;
  status: 'OPTIMAL' | 'LOW_STOCK';
}

export interface ReportsSummaryDto {
  spendByDepartment: ReportSpendByDepartment[];
  supplierPerformance: ReportSupplierPerformance[];
  inventoryHealth: ReportInventoryStock[];
  monthlyProcurementTrend: { month: string; amount: number; orderCount: number }[];
}

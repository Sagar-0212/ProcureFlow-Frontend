export type UserRole =
  | 'ADMIN'
  | 'EMPLOYEE'
  | 'MANAGER'
  | 'PROCUREMENT_OFFICER'
  | 'FINANCE_OFFICER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  departmentId: string;
  departmentName: string;
  avatar?: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  budget: number;
  managerId?: string;
  managerName?: string;
  description?: string;
  active?: boolean;
  isActive?: boolean;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  active?: boolean;
  isActive?: boolean;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  categoryId?: string | number;
  unit: string;
  defaultPrice: number;
  currentStock: number;
  reorderLevel: number;
  leadTimeDays: number;
  averageMonthlyUsage: number;
  description?: string;
  isActive?: boolean;
  active?: boolean;
}

export interface Supplier {
  id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  gstNumber: string;
  paymentTerms: string;
  rating: number; // 1 to 5
  supplierCode?: string;
  isActive: boolean;
  active?: boolean;
}

// Exactly matching Spring Boot backend statuses
export type PRStatus = 
  | 'DRAFT' 
  | 'SUBMITTED'
  | 'PENDING_APPROVAL' 
  | 'APPROVED' 
  | 'REJECTED' 
  | 'CANCELLED';

export interface PurchaseRequestItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  estimatedUnitPrice: number;
  estimatedTotal: number;
}

export interface ApprovalAction {
  id: string;
  purchaseRequestId: string;
  approverId: string;
  approverName: string;
  action: 'APPROVED' | 'REJECTED';
  comments: string;
  approvedAt: string;
}

export interface PurchaseRequest {
  id: string;
  requestNumber: string; // e.g. PR-1001
  requestedBy: string; // User ID
  requesterName: string;
  departmentId: string;
  departmentName: string;
  title?: string;
  reason: string;
  estimatedTotal: number;
  status: PRStatus;
  submittedAt: string;
  createdAt: string;
  items: PurchaseRequestItem[];
  approvalHistory: ApprovalAction[];
}

export interface ApprovalRule {
  id: string;
  minAmount: number;
  maxAmount: number;
  requiredRole: UserRole;
  approvalLevel: number;
  description: string;
  isActive?: boolean;
  active?: boolean;
}

export interface QuotationItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  taxPercent: number;
  discount: number;
  total: number;
}

export interface Quotation {
  id: string;
  quotationNumber: string; // e.g. QT-2026-001
  purchaseRequestId: string;
  supplierId: string;
  supplierName: string;
  quotationDate: string;
  validUntil: string;
  subtotal: number;
  tax: number;
  discount: number;
  totalAmount: number;
  deliveryDays: number;
  warrantyPeriod: string; // e.g. "36 Months On-site"
  paymentTerms: string;
  status: 'DRAFT' | 'SUBMITTED' | 'SELECTED' | 'REJECTED' | 'ACCEPTED' | 'PENDING';
  items: QuotationItem[];
  notes?: string;
}

// Exactly matching Spring Boot backend statuses
export type POStatus = 
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SENT_TO_SUPPLIER'
  | 'PARTIALLY_RECEIVED' 
  | 'FULLY_RECEIVED' 
  | 'COMPLETED'
  | 'CANCELLED';

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitPrice: number;
  tax: number;
  total: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string; // e.g. PO-3001
  purchaseRequestId: string;
  supplierId: string;
  supplierName: string;
  quotationId?: string;
  createdBy: string;
  creatorName: string;
  orderDate: string;
  expectedDeliveryDate: string;
  subtotal: number;
  tax: number;
  totalAmount: number;
  paymentTerms: string;
  status: POStatus;
  notes?: string;
  items: PurchaseOrderItem[];
}

export interface GoodsReceiptItem {
  id: string;
  poItemId: string;
  productId: string;
  productName: string;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  rejectionReason?: string;
}

export interface GoodsReceipt {
  id: string;
  receiptNumber: string; // e.g. GRN-2001
  purchaseOrderId: string;
  poNumber: string;
  receivedBy: string;
  receiverName: string;
  receiptDate: string;
  notes: string;
  carrier: string;
  trackingNumber: string;
  items: GoodsReceiptItem[];
}

// Exactly matching Spring Boot backend statuses
export type InvoiceStatus =
  | 'PENDING_VERIFICATION'
  | 'MATCHED'
  | 'MISMATCH'
  | 'APPROVED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'REJECTED';

export interface InvoiceItem {
  id: string;
  /** Backend PO line this invoice line bills. */
  purchaseOrderItemId?: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  tax: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // e.g. INV-9042
  supplierId: string;
  supplierName: string;
  purchaseOrderId: string;
  poNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  tax: number;
  totalAmount: number;
  /** Backend-computed sum of COMPLETED payments. */
  paidAmount: number;
  /** Backend-computed outstanding balance. */
  outstandingAmount: number;
  status: InvoiceStatus;
  items: InvoiceItem[];
  mismatchReason?: string;
}

export interface ThreeWayMatchResult {
  isMatch: boolean;
  status: 'PERFECT_MATCH' | 'QUANTITY_MISMATCH' | 'PRICE_MISMATCH' | 'UNRECEIVED_GOODS';
  summary: string;
  orderedQty: number;
  receivedQty: number;
  invoicedQty: number;
  poUnitPrice: number;
  invoicedUnitPrice: number;
  poTotal: number;
  invoicedTotal: number;
  discrepancies: string[];
  canPay: boolean;
}

// Exactly matching Spring Boot backend statuses
export type PaymentMethod =
  | 'BANK_TRANSFER'
  | 'UPI'
  | 'CHEQUE'
  | 'CASH'
  | 'OTHER';

// Exactly matching Spring Boot backend statuses
export type PaymentStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface Payment {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceNumber: string;
  processedBy: string;
  processorName: string;
  status: PaymentStatus;
}

// Exactly matching Spring Boot backend statuses
export type InventoryTransactionType =
  | 'RECEIPT'
  | 'ADJUSTMENT'
  | 'RETURN';

export interface InventoryTransaction {
  id: string;
  productId: string;
  productName: string;
  transactionType: InventoryTransactionType;
  quantity: number; // positive or negative
  stockAfter: number;
  referenceType?: string;
  referenceNumber: string;
  performedBy: string;
  timestamp: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  /** RECORDED (role stored with the event) or CURRENT_ASSIGNMENT (older event: actor's role today). */
  userRoleSource?: 'RECORDED' | 'CURRENT_ASSIGNMENT';
  action: string;
  entityType: string;
  entityId: string;
  entityReference: string;
  description: string;
}

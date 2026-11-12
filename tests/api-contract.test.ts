/**
 * Frontend -> Spring Boot API contract test (no extra dependencies).
 *
 * Loads src/services/apiServices.ts through Vite's SSR loader (so import.meta.env works), replaces
 * fetch with a recorder, calls each service and asserts the exact method, URL and JSON body against
 * the backend DTOs: CreateInvoiceRequest, CreatePaymentRequest, InventoryAdjustmentRequest, and the
 * match / approve / inventory endpoints. It never talks to a real server.
 *
 * Run: npm run test:contract
 */
import { createServer } from 'vite';
import assert from 'node:assert/strict';

type Call = { method: string; url: string; body: any };
const calls: Call[] = [];
let nextResponse: any = {};

(globalThis as any).localStorage = {
  store: new Map<string, string>(),
  getItem(k: string) { return this.store.get(k) ?? null; },
  setItem(k: string, v: string) { this.store.set(k, v); },
  removeItem(k: string) { this.store.delete(k); },
};
(globalThis as any).window = { dispatchEvent() { return true; } };
(globalThis as any).CustomEvent = class { constructor(public type: string) {} };
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  calls.push({ method: init.method || 'GET', url: String(url), body: init.body ? JSON.parse(init.body) : undefined });
  const payload = JSON.stringify(nextResponse);
  return new Response(payload, { status: 200, headers: { 'content-type': 'application/json' } });
};

const results: { name: string; ok: boolean; error?: string }[] = [];
async function test(name: string, fn: () => Promise<void>) {
  calls.length = 0;
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e: any) {
    results.push({ name, ok: false, error: e?.message || String(e) });
  }
}
const last = () => calls[calls.length - 1];

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const svc: any = await server.ssrLoadModule('/src/services/apiServices.ts');

  await test('invoice create posts CreateInvoiceRequest with purchaseOrderItemId lines', async () => {
    await svc.invoiceService.create({
      purchaseOrderId: 7,
      supplierInvoiceNumber: 'SUP-123',
      invoiceDate: '2026-11-07',
      dueDate: '2026-12-07',
      taxAmount: 0,
      items: [
        { purchaseOrderItemId: 11, quantity: 5, unitPrice: 95 },
        { purchaseOrderItemId: 12, quantity: 4, unitPrice: 240 },
      ],
    });
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/invoices$/);
    assert.equal(last().body.supplierInvoiceNumber, 'SUP-123');
    assert.deepEqual(last().body.items.map((i: any) => i.purchaseOrderItemId), [11, 12]);
    assert.ok(!('invoiceNumber' in last().body), 'must not send legacy invoiceNumber');
    assert.ok(last().body.items.every((i: any) => !('productId' in i)), 'must not send productId lines');
  });

  await test('three-way match is fetched from the backend', async () => {
    await svc.invoiceService.getMatch(42);
    assert.equal(last().method, 'GET');
    assert.match(last().url, /\/api\/invoices\/42\/match$/);
  });

  await test('invoice approval is an explicit backend call', async () => {
    await svc.invoiceService.approve(42);
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/invoices\/42\/approve$/);
  });

  await test('partial payment amount is sent as an exact decimal string (no float)', async () => {
    await svc.paymentService.process({
      invoiceId: '42', paymentMethod: 'BANK_TRANSFER', transactionReference: 'TXN-P',
      paymentDate: '2026-11-07', amount: '250.10',
    });
    assert.equal(last().body.amount, '250.10');
    assert.equal(typeof last().body.amount, 'string');
  });

  await test('payment history uses GET /api/payments?invoiceId=', async () => {
    nextResponse = [];
    await svc.paymentService.getAll(42);
    assert.equal(last().method, 'GET');
    assert.match(last().url, /\/api\/payments\?invoiceId=42$/);
    nextResponse = {};
  });

  await test('approval decisions go to /api/approvals/{id}/approve|reject; queue from /pending', async () => {
    nextResponse = [];
    await svc.approvalService.getPending();
    assert.match(last().url, /\/api\/approvals\/pending$/);
    nextResponse = {};
    await svc.approvalService.approve(7, 'ok');
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/approvals\/7\/approve$/);
    await svc.approvalService.reject(7, 'no budget');
    assert.match(last().url, /\/api\/approvals\/7\/reject$/);
    assert.equal(last().body.comments, 'no budget');
  });

  await test('payment posts CreatePaymentRequest and never a status', async () => {
    await svc.paymentService.process({
      invoiceId: '42', paymentMethod: 'BANK_TRANSFER', transactionReference: 'TXN-1',
      paymentDate: '2026-11-07', amount: '1435.00',
    });
    const b = last().body;
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/payments$/);
    assert.deepEqual(Object.keys(b).sort(), ['amount', 'invoiceId', 'paymentDate', 'paymentMethod', 'transactionReference']);
    assert.equal(b.invoiceId, 42);
    assert.ok(!('status' in b), 'client must not choose a payment status');
    assert.ok(!('referenceNumber' in b), 'must use transactionReference');
  });

  await test('PO PDF download sends the logged-in user token (same key as the API client)', async () => {
    const client: any = await server.ssrLoadModule('/src/services/apiClient.ts');
    client.setAuthToken('contract-test-token');
    const recorded: any[] = [];
    const realFetch = (globalThis as any).fetch;
    (globalThis as any).fetch = async (url: string, init: any = {}) => {
      recorded.push({ url: String(url), headers: init.headers || {} });
      return new Response('PO TEXT', { status: 200, headers: { 'content-type': 'text/plain' } });
    };
    try {
      const text = await svc.purchaseOrderService.getPdfText(5);
      assert.equal(text, 'PO TEXT');
      assert.match(recorded[0].url, /\/api\/purchase-orders\/5\/pdf$/);
      assert.equal(recorded[0].headers.Authorization, 'Bearer contract-test-token');
    } finally {
      (globalThis as any).fetch = realFetch;
      client.setAuthToken(null);
    }
  });

  await test('inventory stock is loaded from GET /api/inventory', async () => {
    nextResponse = [];
    await svc.inventoryService.getAll();
    assert.equal(last().method, 'GET');
    assert.match(last().url, /\/api\/inventory$/);
    nextResponse = {};
  });

  await test('stock adjustment uses /api/inventory/{productId}/adjust with quantityChange', async () => {
    await svc.inventoryService.adjustStock({ productId: 9, quantity: 3, type: 'RETURN', remarks: 'damaged' });
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/inventory\/9\/adjust$/);
    assert.deepEqual(last().body, { quantityChange: -3, notes: 'damaged' });
  });

  await test('inventory ledger uses /api/inventory/transactions with optional productId', async () => {
    nextResponse = [];
    await svc.inventoryService.getTransactions(9);
    assert.match(last().url, /\/api\/inventory\/transactions\?productId=9$/);
    nextResponse = {};
  });
} finally {
  await server.close();
}

// ---------------------------------------------------------------------------------------------
// Static drift checks against the Spring Boot sources: every field the frontend reads or sends must
// still exist in the backend DTOs, and status unions must match the Java enums exactly.
// BACKEND_DIR overrides the default location; the section is skipped (not failed) if it is absent.
// ---------------------------------------------------------------------------------------------
const fs = await import('node:fs');
const path = await import('node:path');
const backendDir = process.env.BACKEND_DIR || 'D:/ThinkCloud/ProcureFlow/backend';
const javaRoot = path.join(backendDir, 'src/main/java/com/procureflow');

if (!fs.existsSync(javaRoot)) {
  console.log(`SKIP  DTO drift checks (backend sources not found at ${javaRoot})`);
} else {
  const javaFields = (rel: string): Set<string> => {
    const src = fs.readFileSync(path.join(javaRoot, rel), 'utf8');
    return new Set([...src.matchAll(/private\s+[\w.<>, ]+\s+(\w+)\s*;/g)].map((m) => m[1]));
  };
  const javaEnum = (rel: string): string[] => {
    const src = fs.readFileSync(path.join(javaRoot, rel), 'utf8');
    const body = src.slice(src.indexOf('{') + 1, src.lastIndexOf('}'));
    return body.split(/[,;]/).map((s) => s.trim()).filter((s) => /^[A-Z_]+$/.test(s));
  };
  const tsUnion = (name: string): string[] => {
    const src = fs.readFileSync('src/types/backend.ts', 'utf8');
    const m = src.match(new RegExp(`export type ${name} =([^;]+);`));
    return m ? [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]) : [];
  };
  const requireFields = (rel: string, fields: string[]) => async () => {
    const have = javaFields(rel);
    const missing = fields.filter((f) => !have.has(f));
    assert.deepEqual(missing, [], `${rel} is missing ${missing.join(', ')}`);
  };

  await test('drift: InvoiceResponse has every field the frontend maps (incl. paid/outstanding)', requireFields('dto/invoice/InvoiceResponse.java',
    ['id', 'invoiceNumber', 'supplierInvoiceNumber', 'purchaseOrderId', 'purchaseOrderNumber', 'supplierId', 'supplierName', 'invoiceDate',
     'dueDate', 'subtotal', 'taxAmount', 'totalAmount', 'paidAmount', 'outstandingAmount', 'status', 'mismatchReason', 'items']));
  await test('drift: InvoiceItemResponse fields', requireFields('dto/invoice/InvoiceItemResponse.java',
    ['id', 'purchaseOrderItemId', 'productId', 'productName', 'quantity', 'unitPrice', 'totalPrice']));
  await test('drift: CreateInvoiceRequest / InvoiceItemRequest accept what the frontend sends', async () => {
    await requireFields('dto/invoice/CreateInvoiceRequest.java', ['purchaseOrderId', 'supplierInvoiceNumber', 'invoiceDate', 'dueDate', 'taxAmount', 'items'])();
    await requireFields('dto/invoice/InvoiceItemRequest.java', ['purchaseOrderItemId', 'quantity', 'unitPrice'])();
  });
  await test('drift: CreatePaymentRequest accepts the frontend payment body', requireFields('dto/payment/CreatePaymentRequest.java',
    ['invoiceId', 'paymentDate', 'amount', 'paymentMethod', 'transactionReference']));
  await test('drift: PaymentResponse fields used by payment history', requireFields('dto/payment/PaymentResponse.java',
    ['id', 'invoiceId', 'invoiceNumber', 'amount', 'paymentDate', 'paymentMethod', 'transactionReference', 'status']));
  await test('drift: ApprovalResponse exposes required/approver role and ADMIN override', requireFields('dto/approval/ApprovalResponse.java',
    ['id', 'purchaseRequestNumber', 'purchaseRequestTitle', 'totalAmount', 'requestedByEmail', 'requestedByName', 'status', 'comments',
     'requiredRole', 'approverRole', 'adminOverride', 'createdAt']));
  await test('drift: ThreeWayMatchResponse fields mapped by the match screen', requireFields('dto/invoice/ThreeWayMatchResponse.java',
    ['purchaseOrderId', 'purchaseOrderNumber', 'matched', 'mismatchReason', 'itemResults', 'productName', 'poOrderedQuantity',
     'acceptedGoodsReceiptQuantity', 'invoicedQuantity', 'poUnitPrice', 'invoicedUnitPrice', 'quantityMatched', 'priceMatched', 'mismatchDetails']));
  await test('drift: inventory DTOs (stock + ledger)', async () => {
    await requireFields('dto/inventory/InventoryResponse.java', ['productId', 'quantity'])();
    await requireFields('dto/inventory/InventoryTransactionResponse.java', ['id', 'productId', 'productName', 'transactionType', 'quantity',
      'balanceAfter', 'referenceType', 'referenceId', 'transactionDate'])();
  });
  await test('drift: DashboardSummaryResponse has the fields the dashboard reads', requireFields('dto/dashboard/DashboardSummaryResponse.java',
    ['totalPurchaseRequests', 'pendingApprovals', 'activePurchaseOrders', 'partialDeliveries', 'totalInvoices', 'mismatchedInvoices',
     'verifiedInvoices', 'totalInventoryValuation', 'lowStockItemsCount']));
  await test('drift: AuditLogResponse provides the fields the audit table renders and searches', requireFields('dto/audit/AuditLogResponse.java',
    ['id', 'userId', 'userName', 'userRole', 'userRoleSource', 'action', 'entityType', 'entityId', 'entityReference', 'description', 'timestamp']));
  await test('drift: frontend InvoiceStatus union equals the Java enum (incl. PARTIALLY_PAID)', async () => {
    assert.deepEqual([...tsUnion('InvoiceStatus')].sort(), javaEnum('enums/InvoiceStatus.java').sort());
  });
  await test('drift: frontend PaymentStatus union equals the Java enum', async () => {
    assert.deepEqual([...tsUnion('PaymentStatus')].sort(), javaEnum('enums/PaymentStatus.java').sort());
  });
}

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.error ? `\n      ${r.error}` : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} contract tests passed`);
process.exit(failed ? 1 : 0);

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

  // ------------------------------------------------------------------ Forgot / Reset password
  const RESET_TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd'; // 43 chars, base64url like the backend's

  await test('forgot password posts only the trimmed email to /api/auth/forgot-password', async () => {
    nextResponse = { message: 'If an account exists for that email address, a password reset link has been sent.' };
    const res = await svc.authService.forgotPassword('  priya@example.com ');
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/auth\/forgot-password$/);
    assert.deepEqual(last().body, { email: 'priya@example.com' });
    assert.match(res.message, /^If an account exists/);
    nextResponse = {};
  });

  await test('reset password posts { token, newPassword } to /api/auth/reset-password', async () => {
    await svc.authService.resetPassword(RESET_TOKEN, 'Fresh#Start-9073');
    assert.equal(last().method, 'POST');
    assert.match(last().url, /\/api\/auth\/reset-password$/);
    assert.deepEqual(last().body, { token: RESET_TOKEN, newPassword: 'Fresh#Start-9073' });
  });

  const pr: any = await server.ssrLoadModule('/src/utils/passwordReset.ts');

  await test('reset token is read only from a well-formed #reset= fragment', async () => {
    assert.equal(pr.extractResetToken(`#reset=${RESET_TOKEN}`), RESET_TOKEN);
    assert.equal(pr.extractResetToken(`#reset=${RESET_TOKEN}&x=1`), RESET_TOKEN);
    for (const bad of ['', '#', '#reset=', '#reset=short', '#reset=has spaces in it here!!', '#reset=<script>alert(1)</script>', `#other=${RESET_TOKEN}`, `?reset=${RESET_TOKEN}`]) {
      assert.equal(pr.extractResetToken(bad), null, `should reject ${bad}`);
    }
  });

  await test('reset token is removed from the address bar after reading (no reload, no history entry)', async () => {
    const replaced: any[] = [];
    const fakeWindow = (hash: string) => ({
      location: { hash, pathname: '/', search: '?tab=x' },
      history: { state: { keep: 1 }, replaceState: (...args: any[]) => replaced.push(args) },
    });
    assert.equal(pr.consumeResetTokenFromUrl(fakeWindow(`#reset=${RESET_TOKEN}`)), RESET_TOKEN);
    assert.deepEqual(replaced[0], [{ keep: 1 }, '', '/?tab=x']);
    assert.ok(!String(replaced[0][2]).includes(RESET_TOKEN));
    // A malformed reset fragment is also cleared, but yields no token.
    assert.equal(pr.consumeResetTokenFromUrl(fakeWindow('#reset=<bad>')), null);
    assert.equal(replaced.length, 2);
    // Unrelated fragments are left alone; missing location/history is tolerated.
    assert.equal(pr.consumeResetTokenFromUrl(fakeWindow('#section-2')), null);
    assert.equal(replaced.length, 2);
    assert.equal(pr.consumeResetTokenFromUrl({} as any), null);
  });

  await test('client password check mirrors the backend PasswordPolicy', async () => {
    assert.equal(pr.passwordPolicyViolation('Kx7#mPq2vLw9'), null);
    assert.equal(pr.passwordPolicyViolation('correct horse battery 42'), null);
    assert.match(pr.passwordPolicyViolation(''), /required/);
    assert.match(pr.passwordPolicyViolation(' Kx7#mPq2vLw9'), /start or end with a space/);
    assert.match(pr.passwordPolicyViolation('Kx7#mPq2'), /at least 12 characters/);
    assert.match(pr.passwordPolicyViolation('Aa1' + '€'.repeat(24)), /at most 72 bytes/);
    assert.equal(pr.passwordPolicyViolation('Aa1' + '€'.repeat(23)), null);
    assert.match(pr.passwordPolicyViolation('abcdefghijklmn'), /three of/);
    assert.match(pr.passwordPolicyViolation('MyPassword123!'), /placeholder/);
  });

  // Server-side render of the real components (same React instance Vite resolves for them).
  const React: any = (await import('react')).default;
  const { renderToString }: any = await import('react-dom/server');
  const forgotMod: any = await server.ssrLoadModule('/src/components/auth/ForgotPasswordForm.tsx');
  const resetMod: any = await server.ssrLoadModule('/src/components/auth/ResetPasswordForm.tsx');
  const loginMod: any = await server.ssrLoadModule('/src/components/auth/LoginPage.tsx');
  const authMod: any = await server.ssrLoadModule('/src/context/AuthContext.tsx');
  const noop = () => {};

  await test('UI: login page offers "Forgot password?" and keeps the sign-in form', async () => {
    const html = renderToString(React.createElement(authMod.AuthProvider, null, React.createElement(loginMod.LoginPage)));
    assert.match(html, /Forgot password\?/);
    assert.match(html, /Sign in to your account/);
    assert.match(html, /type="password"/);
  });

  await test('UI: login page offers every demo role; only demo emails use the demo sign-in', async () => {
    const demo: any = await server.ssrLoadModule('/src/utils/demoAccounts.ts');
    const html = renderToString(React.createElement(authMod.AuthProvider, null, React.createElement(loginMod.LoginPage)));
    for (const account of demo.DEMO_ACCOUNTS) {
      assert.ok(html.includes(`>${account.label}<`), `${account.label} button is missing`);
      assert.equal(demo.isDemoEmail(account.email), true);
    }
    assert.equal(demo.DEMO_ACCOUNTS.length, 5);
    for (const other of ['admin@procureflow.com', 'employee@procureflow.demo', 'x@demo.procureflow.example.com', '', null]) {
      assert.equal(demo.isDemoEmail(other), false);
    }
  });

  await test('UI: a reset token opens the "choose a new password" form and is never rendered', async () => {
    const html = renderToString(React.createElement(authMod.AuthProvider, null,
      React.createElement(loginMod.LoginPage, { resetToken: RESET_TOKEN, onResetFlowFinished: noop })));
    assert.match(html, /Choose a new password/);
    assert.ok(!html.includes(RESET_TOKEN), 'token must not appear in the DOM');
    assert.ok(!/Sign in to your account/.test(html));
  });

  await test('UI: forgot-password form has an email field, submit and back link', async () => {
    const html = renderToString(React.createElement(forgotMod.ForgotPasswordForm, { initialEmail: 'priya@example.com', onBack: noop }));
    assert.match(html, /type="email"/);
    assert.match(html, /value="priya@example.com"/);
    assert.match(html, /Send reset link/);
    assert.match(html, /Back to sign in/);
  });

  await test('UI: reset form asks for the new password twice with new-password autocomplete', async () => {
    const html = renderToString(React.createElement(resetMod.ResetPasswordForm,
      { token: RESET_TOKEN, onSuccess: noop, onCancel: noop, onRequestNewLink: noop }));
    assert.equal((html.match(/autoComplete="new-password"|autocomplete="new-password"/g) || []).length, 2);
    assert.match(html, /Confirm new password/);
    assert.match(html, /disabled=""/); // submit disabled until a valid, matching password is entered
    assert.ok(!html.includes(RESET_TOKEN));
  });

  await test('reset token never touches localStorage or sessionStorage code paths', async () => {
    const fsMod = await import('node:fs');
    for (const file of ['src/utils/passwordReset.ts', 'src/components/auth/ResetPasswordForm.tsx', 'src/components/auth/LoginPage.tsx', 'src/App.tsx']) {
      const src = fsMod.readFileSync(file, 'utf8');
      assert.ok(!/(localStorage|sessionStorage)\.setItem\([^)]*[Rr]eset/.test(src), `${file} must not store the reset token`);
      assert.ok(!/console\.(log|info|debug|warn|error)\([^)]*(token|password)/i.test(src), `${file} must not log token/password`);
    }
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
const backendDir = process.env.BACKEND_DIR || '../ProcureFlow_Backend/ProcureFlow/backend';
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
  await test('drift: demo roles, emails and password match the backend demo accounts', async () => {
    const java = fs.readFileSync(path.join(javaRoot, 'demo/DemoAccounts.java'), 'utf8');
    const ts = fs.readFileSync('src/utils/demoAccounts.ts', 'utf8');
    const domain = ts.match(/DEMO_DOMAIN = '([^']+)'/)![1];
    const fromTs = [...ts.matchAll(/role: '(\w+)'.*email: `(\w+)\$/g)].map((m) => `${m[2]}${domain} ${m[1]}`).sort();
    const fromJava = [...java.matchAll(/\("([^"]+@[^"]+)".*RoleName\.(\w+)/g)].map((m) => `${m[1]} ${m[2]}`).sort();
    assert.equal(fromTs.length, 5);
    assert.deepEqual(fromTs, fromJava);
    assert.equal(ts.match(/DEMO_PASSWORD = '([^']+)'/)![1], java.match(/PASSWORD = "([^"]+)"/)![1]);
  });
  await test('drift: password reset request DTOs accept what the frontend sends; endpoints are public', async () => {
    await requireFields('dto/auth/ForgotPasswordRequest.java', ['email'])();
    await requireFields('dto/auth/ResetPasswordRequest.java', ['token', 'newPassword'])();
    const sec = fs.readFileSync(path.join(javaRoot, 'security/SecurityConfig.java'), 'utf8');
    assert.match(sec, /"\/api\/auth\/forgot-password", "\/api\/auth\/reset-password"\)\.permitAll\(\)/);
    const svcSrc = fs.readFileSync(path.join(javaRoot, 'service/PasswordResetService.java'), 'utf8');
    assert.match(svcSrc, /"\/#reset=" \+ rawToken/, 'backend link format must match the frontend #reset= parser');
  });
  await test('drift: frontend PaymentStatus union equals the Java enum', async () => {
    assert.deepEqual([...tsUnion('PaymentStatus')].sort(), javaEnum('enums/PaymentStatus.java').sort());
  });
}

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.error ? `\n      ${r.error}` : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} contract tests passed`);
process.exit(failed ? 1 : 0);

import express from 'express';
import dotenv from 'dotenv';
dotenv.config();

const app = express();
app.use(express.json());

// -------------------------------------------------------------
// Live Spring Boot Backend Integration for Auth & Master Data
// -------------------------------------------------------------
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8080';

async function forwardToBackend(req: express.Request, res: express.Response) {
  try {
    const targetUrl = `${BACKEND_URL}${req.originalUrl}`;
    const headers: Record<string, string> = {};
    if (req.headers['authorization']) {
      headers['authorization'] = req.headers['authorization'] as string;
    }
    if (req.headers['content-type']) {
      headers['content-type'] = req.headers['content-type'] as string;
    }
    if (req.headers['accept']) {
      headers['accept'] = req.headers['accept'] as string;
    }

    const options: RequestInit = {
      method: req.method,
      headers,
    };

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0) {
      options.body = JSON.stringify(req.body);
    }

    const backendRes = await fetch(targetUrl, options);
    res.status(backendRes.status);

    if (backendRes.status === 204) {
      return res.status(204).end();
    }

    // Pass the body through byte-for-byte. Parsing and re-serialising JSON here would push BigDecimal
    // money values through JavaScript doubles (e.g. 1910.00 -> 1910, and precision loss on large amounts).
    const contentType = backendRes.headers.get('content-type') || '';
    const body = await backendRes.text();
    if (contentType) {
      res.type(contentType);
    }
    return res.send(body);
  } catch (err: any) {
    console.error(`[Backend Proxy Error] ${req.method} ${req.originalUrl}:`, err.message);
    return res.status(502).json({
      error: 'Backend Unreachable',
      message: `Failed to connect to Spring Boot backend at ${BACKEND_URL}: ${err.message}`,
    });
  }
}

// Every Spring Boot controller is mounted under /api (auth, departments, categories, products,
// suppliers, purchase-requests, approval-rules, approvals, quotations, purchase-orders,
// goods-receipts, inventory, invoices, payments, dashboard, reports, audit-logs, health).
// Forwarding the whole prefix means no route can be silently missed, and unknown /api paths get
// the backend's JSON 404 instead of falling through to the SPA's index.html.
app.use('/api', forwardToBackend);

// -------------------------------------------------------------
// Vite Middleware / Static SPA Serving
// -------------------------------------------------------------
async function startServer() {
  // `npm start` passes --production so a release can never fall back to the Vite dev server.
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

  if (!isProd) {
    // Development only: Vite is loaded on demand, so production never needs it at runtime.
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProcureFlow Full-Stack Server active on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ProcureFlow server:', err);
});

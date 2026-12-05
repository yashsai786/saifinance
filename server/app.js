import express from 'express';
import { portfolioRouter } from './portfolio.js';
import { accessAdminRouter } from './accessAdmin.js';
import { photosRouter } from './collateralPhotos.js';
import { reportsRouter } from './reports.js';
import { paymentsRouter } from './payments.js';
import { loansRouter } from './loans.js';
import { customersRouter } from './customers.js';
import { authenticate, requireRole } from './middleware/access.js';
import { fileURLToPath } from 'node:url';

export function createApp({ serveFrontend = true } = {}) {
  const app = express();
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));

  app.use(express.json());
  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', service: 'Sai Finance' });
  });
  app.use('/api', authenticate, requireRole);
  app.get('/api/session', (request, response) => {
    response.json({ role: request.role });
  });
  app.use('/api/loans', paymentsRouter, photosRouter);
  app.use('/api/reports', reportsRouter, portfolioRouter);
  app.use('/api/admin', accessAdminRouter);
  app.use('/api/customers', loansRouter, customersRouter);
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'API endpoint not found' });
  });

  if (serveFrontend) {
    app.use(express.static(dist));
    app.get('/{*path}', (_request, response) => {
      response.sendFile('index.html', { root: dist });
    });
  }

  app.use((error, _request, response, _next) => {
    console.error('Request failed:', error.code ?? error.name);
    const status = [400, 413, 502, 503].includes(error.status) ? error.status : 500;
    response.status(status).json({ error: status === 413 ? 'Upload exceeds 8 MB' : status === 400 ? 'Invalid request' : status === 503 ? 'ImageKit is not configured' : status === 502 ? 'ImageKit request failed' : 'Could not process request' });
  });
  return app;
}

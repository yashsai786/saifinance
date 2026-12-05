import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { AuthGate } from './AuthGate.jsx';
import { Customers } from './Customers.jsx';
import { Loans } from './Loans.jsx';
import { Payments } from './Payments.jsx';
import { Dues } from './Dues.jsx';
import { CustomerStatement, Portfolio } from './FinanceReports.jsx';
import { ManageAccess } from './ManageAccess.jsx';
import { PaymentReceipt } from './PaymentReceipt.jsx';
import './styles.css';

function Health() {
  const [message, setMessage] = useState('Checking API…');

  useEffect(() => {
    const controller = new AbortController();
    async function checkHealth() {
      try {
        const response = await fetch('/api/health', { signal: controller.signal });
        if (!response.ok) throw new Error('Request failed');
        const data = await response.json();
        if (data.status !== 'ok') throw new Error('Unexpected status');
        setMessage('API connected');
      } catch {
        if (!controller.signal.aborted) setMessage('Could not connect to the API.');
      }
    }
    checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <>
      <h1 className="text-3xl font-semibold">Connection status</h1>
      <p className="mt-4 text-slate-600" role="status">{message}</p>
    </>
  );
}

function App({ signOut, busy, error, role }) {
  return (
    <BrowserRouter>
      <div className="workspace">
        <aside className="workspace-rail print:hidden">
          <NavLink className="brand" to="/" end><span className="brand-mark" aria-hidden="true">₹</span>Sai Finance</NavLink>
          <nav aria-label="Main navigation" className="workspace-nav">
            <NavLink to="/" end>Overview</NavLink>
            <NavLink to="/customers">Customers</NavLink>
            <NavLink to="/dues">Dues</NavLink>
            {role === "admin" && <NavLink to="/access">Manage access</NavLink>}
            <NavLink to="/status">Connection status</NavLink>
          </nav>
          <div className="workspace-account">
            <p>{role === "admin" ? "Administrator" : "Staff access"}</p>
            <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
          </div>
        </aside>
        <main className="workspace-content">
        {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
        <Routes>
          <Route path="/" element={<Portfolio />} />
          <Route path="/customers/:customerId/statement" element={<CustomerStatement />} />
          {role === "admin" && <Route path="/access" element={<ManageAccess />} />}
          <Route path="/customers" element={<Customers />} />
          <Route path="/customers/:customerId/loans" element={<Loans />} />
          <Route path="/customers/:customerId/loans/:loanId/payments" element={<Payments />} />
          <Route path="/loans/:loanId/receipts/:paymentId" element={<PaymentReceipt />} />
          <Route path="/dues" element={<Dues />} />
          <Route path="/status" element={<Health />} />
          <Route path="*" element={<h1 className="text-3xl font-semibold">Page not found</h1>} />
        </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')).render(
  <AuthGate>{(signOut, busy, error, role) => <App signOut={signOut} busy={busy} error={error} role={role} />}</AuthGate>,
);

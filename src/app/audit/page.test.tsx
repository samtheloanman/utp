import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AuditPage from './page';

describe('/audit Legislative Fraud, Corruption & Clean Promotion page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          enactedDossiers: [],
          promotedCleanBills: [],
          storedBillAudits: [],
        }),
      }),
    );
  });

  it('switches across New Bill Scanner, Past Enacted Audits, and People-First Clean Legislation tabs', async () => {
    render(<AuditPage />);

    expect(
      screen.getByRole('heading', { name: /Legislative Fraud, Corruption & Integrity Audit/i }),
    ).toBeInTheDocument();

    // Run preset omnibus risk scan locally/via button
    fireEvent.click(screen.getByRole('button', { name: /Load Omnibus No-Bid Sample/i }));
    fireEvent.click(screen.getByRole('button', { name: /Run Integrity Audit/i }));

    await waitFor(() => {
      expect(screen.getByText(/High Scrutiny/i)).toBeInTheDocument();
    });

    // Switch to Past Enacted Legislation Audits (#4)
    fireEvent.click(screen.getByRole('tab', { name: /Past Enacted Audits/i }));
    expect(
      screen.getByText(/Emergency Relief & Small Business Loan Self-Certification Provisions/i),
    ).toBeInTheDocument();

    // Switch to Promote Clean Legislation (#6)
    fireEvent.click(screen.getByRole('tab', { name: /Promote Clean Legislation/i }));
    expect(
      screen.getByText(/72-Hour Public Machine-Readable Diff & Single-Subject Appropriations Standard/i),
    ).toBeInTheDocument();
  });
});

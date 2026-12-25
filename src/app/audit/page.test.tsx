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

  it('prefills and immediately audits a stored bill from URL query parameters instead of loading S.B. 104', async () => {
    const qs = new URLSearchParams({
      billNumber: 'H.R. 7420',
      title: 'Emergency Sole-Source IT Modernization Rider Act',
      jurisdiction: 'US Federal',
      sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/7420',
      billText:
        'Notwithstanding any other provision of law, competitive bidding requirements are waived for sole-source IT contracts with no CBO fiscal cost estimate.',
    });
    window.history.replaceState({}, '', `/audit?${qs.toString()}`);

    try {
      render(<AuditPage />);

      expect((screen.getByLabelText(/Bill Number/i) as HTMLInputElement).value).toBe('H.R. 7420');
      expect((screen.getByLabelText(/Bill Title/i) as HTMLInputElement).value).toBe(
        'Emergency Sole-Source IT Modernization Rider Act',
      );
      expect((screen.getByLabelText(/Jurisdiction/i) as HTMLInputElement).value).toBe('US Federal');
      expect((screen.getByLabelText(/Official Source URL/i) as HTMLInputElement).value).toBe(
        'https://www.congress.gov/bill/119th-congress/house-bill/7420',
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /Emergency Sole-Source IT Modernization Rider Act/i }),
        ).toBeInTheDocument();
      });
      expect(screen.queryByText(/S\.B\. 104/i)).not.toBeInTheDocument();
      expect(screen.getByText(/No-Bid \/ Sole-Source Procurement Waiver/i)).toBeInTheDocument();
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });
});

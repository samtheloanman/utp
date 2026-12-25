import React from 'react';
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LearnBitcoinPage from './page';

describe('/learn/bitcoin L2, PQE Transition & AutoResearch page', () => {
  it('displays Chain 31 deployment contracts, honest Mainnet gates, UTXO PQE diagnostic, and AutoResearch sliders', () => {
    render(<LearnBitcoinPage />);

    expect(
      screen.getByRole('heading', {
        name: /Bitcoin Layer-2, Post-Quantum Encryption & Hash-Power Resilience/i,
      }),
    ).toBeInTheDocument();

    // Honest testnet status & contract address
    expect(screen.getByText(/0x0437E78E9217DA39C4e8c1a36fDCE45A746a948F/i)).toBeInTheDocument();
    expect(screen.getByText(/Chain 31 Testnet Deployed · Chain 30 Mainnet Gated/i)).toBeInTheDocument();

    // Switch UTXO diagnostic to P2PK
    const select = screen.getByLabelText(/Select UTXO /i);
    fireEvent.change(select, { target: { value: 'p2pk' } });
    expect(screen.getByText(/CRITICAL/i)).toBeInTheDocument();

    // Adjust Quantum Urgency slider and verify #1 ranked architecture heading
    const quantumSlider = screen.getByLabelText(/Quantum Urgency/i);
    fireEvent.change(quantumSlider, { target: { value: '95' } });
    expect(
      screen.getByRole('heading', { name: /#1 · Hybrid secp256k1 \+ ML-DSA \(FIPS 204\)/i }),
    ).toBeInTheDocument();

    // Multi-phase execution roadmap rendered with concrete phases and verification gates
    expect(
      screen.getByRole('heading', {
        name: /4\. Multi-Phase Execution Roadmap: Bitcoin L2, PQE Transition & Hash-Power Verification/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Phase 1 · Audited Chain 31 IPQVerifier & UTXO Shor-Exposure Hygiene/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Phase 3 · Low-Subsidy Hash-Power Resilience, Transparent STARKs & Stratum V2/i),
    ).toBeInTheDocument();
  });
});

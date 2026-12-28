import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

const mockConnect = vi.fn();
const mockSwitchChain = vi.fn();
const mockWriteContract = vi.fn();

let accountState: {
  address?: `0x${string}`;
  isConnected: boolean;
  chainId?: number;
} = {
  address: undefined,
  isConnected: false,
  chainId: undefined,
};

let readContractData: Record<string, bigint> = {};

vi.mock('wagmi', () => ({
  useAccount: () => accountState,
  useConnect: () => ({
    connectors: [{ id: 'injected', name: 'Injected' }],
    connect: mockConnect,
    isPending: false,
  }),
  useSwitchChain: () => ({
    switchChain: mockSwitchChain,
    isPending: false,
  }),
  useReadContract: ({ functionName }: { functionName: string }) => ({
    data: readContractData[functionName],
  }),
  useWriteContract: () => ({
    writeContract: mockWriteContract,
    data: undefined,
    error: null,
    isPending: false,
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import { HumanPassEnrol } from './HumanPassEnrol';

const CONTRACT = '0x1111111111111111111111111111111111111111' as const;
const WALLET = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as const;
const NULLIFIER = `0x${'cc'.repeat(32)}` as const;
const SIGNATURE = `0x${'dd'.repeat(65)}` as const;

describe('HumanPassEnrol', () => {
  beforeEach(() => {
    accountState = { address: undefined, isConnected: false, chainId: undefined };
    readContractData = {};
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('always displays required alpha disclosures and prompts sign-in on 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 })),
    );

    render(
      <HumanPassEnrol
        humanPassAddress={null}
        chainId={31}
        networkLabel="Rootstock Testnet · Chain 31"
      />,
    );

    expect(screen.getByTestId('alpha-disclosures')).toHaveTextContent(
      /manual human check, not cryptographic proof of personhood/i,
    );
    expect(screen.getByTestId('alpha-disclosures')).toHaveTextContent(
      /not a secret ballot/i,
    );
    expect(screen.getByTestId('alpha-disclosures')).toHaveTextContent(
      /public on-chain and tied to your wallet/i,
    );

    await waitFor(() => {
      expect(screen.getByTestId('enrol-signin-prompt')).toBeInTheDocument();
    });
  });

  it('renders AlphaTesterAdmin panel when signed-in user is a moderator', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            userId: '550e8400-e29b-41d4-a716-446655440000',
            isModerator: true,
            approval: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ testers: [] }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <HumanPassEnrol
        humanPassAddress={CONTRACT}
        chainId={31}
        networkLabel="Rootstock Testnet · Chain 31"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('alpha-tester-admin')).toBeInTheDocument();
    });
  });

  it('shows gated Step E notice when HumanPass contract is not yet deployed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            userId: '550e8400-e29b-41d4-a716-446655440000',
            isModerator: false,
            approval: { status: 'approved', attested_at: null, wallet_address: null },
          }),
          { status: 200 },
        ),
      ),
    );

    render(
      <HumanPassEnrol
        humanPassAddress={null}
        chainId={31}
        networkLabel="Rootstock Testnet · Chain 31"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('contracts-unconfigured-notice')).toHaveTextContent(
        /awaiting Step E testnet deploy/i,
      );
    });
  });

  it('requests attestation and submits HumanPass.mint via wagmi for an approved connected tester', async () => {
    accountState = { address: WALLET, isConnected: true, chainId: 31 };
    readContractData = { passOfHolder: BigInt(0) };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            userId: '550e8400-e29b-41d4-a716-446655440000',
            isModerator: false,
            approval: { status: 'approved', attested_at: null, wallet_address: null },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            to: WALLET,
            nullifierHash: NULLIFIER,
            deadline: '1900000000',
            nonce: '0',
            signature: SIGNATURE,
            humanPassAddress: CONTRACT,
            chainId: 31,
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <HumanPassEnrol
        humanPassAddress={CONTRACT}
        chainId={31}
        networkLabel="Rootstock Testnet · Chain 31"
      />,
    );

    const mintButton = await screen.findByTestId('mint-humanpass-button');
    fireEvent.click(mintButton);

    await waitFor(() => {
      expect(mockWriteContract).toHaveBeenCalledWith(
        expect.objectContaining({
          address: CONTRACT,
          functionName: 'mint',
          args: [WALLET, NULLIFIER, BigInt(1900000000), SIGNATURE],
          chainId: 31,
        }),
      );
    });

    // Cancelling the wallet prompt must allow a retry without a second attestation request.
    fireEvent.click(mintButton);
    await waitFor(() => expect(mockWriteContract).toHaveBeenCalledTimes(2));
    expect(mockWriteContract.mock.calls[1]).toEqual(mockWriteContract.mock.calls[0]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('submits alpha tester access request for an unapproved signed-in user', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            userId: '550e8400-e29b-41d4-a716-446655440000',
            isModerator: false,
            approval: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            approval: { status: 'pending', attested_at: null, wallet_address: null },
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <HumanPassEnrol
        humanPassAddress={CONTRACT}
        chainId={31}
        networkLabel="Rootstock Testnet · Chain 31"
      />,
    );

    const requestBtn = await screen.findByTestId('request-alpha-button');
    fireEvent.click(requestBtn);

    await waitFor(() => {
      expect(screen.getByTestId('approval-status-badge')).toHaveTextContent(/pending/i);
    });
  });
});

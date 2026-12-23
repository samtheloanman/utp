import React from 'react';
import { getNetworkMetadata } from '@/lib/contracts';
import {
  resolveHumanPassAddress,
  resolveHumanPassChainId,
} from '@/lib/dao/humanPassAttestation';
import { HumanPassEnrol } from '@/components/dao/HumanPassEnrol';

export const dynamic = 'force-dynamic';

export default function EnrolPage() {
  const humanPassAddress = resolveHumanPassAddress();
  const chainId = resolveHumanPassChainId();
  const { networkLabel } = getNetworkMetadata(chainId);

  return (
    <HumanPassEnrol
      humanPassAddress={humanPassAddress}
      chainId={chainId}
      networkLabel={networkLabel}
    />
  );
}

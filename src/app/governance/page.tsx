import React from 'react';
import Link from 'next/link';
import { createDaoReader } from '@/modules/dao-chain/reader';
import { GovernanceClient } from '@/components/governance/GovernanceClient';

export const revalidate = 15;

export default async function GovernancePage() {
  const overview = await createDaoReader().readOverview();
  return (
    <>
      <div
        data-testid="humanpass-enrol-banner"
        style={{
          background: 'var(--primary-soft)',
          borderBottom: '1px solid var(--border-2)',
          padding: '10px 24px',
        }}
      >
        <div
          style={{
            maxWidth: '1340px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            fontSize: '0.86rem',
            color: 'var(--ink)',
          }}
        >
          <span>
            <strong>Alpha HumanPass Enrolment:</strong> One approved tester, one binding vote
            (manual human check; on-chain votes are public).
          </span>
          <Link href="/enrol" className="btn btn-primary btn-sm">
            Enrol for HumanPass
          </Link>
        </div>
      </div>
      <GovernanceClient overview={overview} />
    </>
  );
}

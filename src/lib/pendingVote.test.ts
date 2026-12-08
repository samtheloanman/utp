import { beforeEach, describe, expect, it } from 'vitest';
import { savePendingVote, takePendingVote } from './pendingVote';

const B = '11111111-1111-4111-8111-111111111111';
const O = '22222222-2222-4222-8222-222222222222';

describe('pendingVote', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('returns a saved vote once, then nothing', () => {
    savePendingVote({ ballotId: B, optionId: O, cohort: 'in_country' }, 1000);
    expect(takePendingVote(2000)).toEqual({ ballotId: B, optionId: O, cohort: 'in_country' });
    expect(takePendingVote(2000)).toBeNull();
  });

  it('drops a vote older than 15 minutes', () => {
    savePendingVote({ ballotId: B, optionId: O, cohort: 'global' }, 0);
    expect(takePendingVote(15 * 60 * 1000 + 1)).toBeNull();
  });

  it('rejects tampered storage', () => {
    window.sessionStorage.setItem('utp:pendingVote', JSON.stringify({ ballotId: 'x', optionId: O, cohort: 'global', savedAt: 1 }));
    expect(takePendingVote(2)).toBeNull();
    window.sessionStorage.setItem('utp:pendingVote', JSON.stringify({ ballotId: B, optionId: O, cohort: 'admin', savedAt: 1 }));
    expect(takePendingVote(2)).toBeNull();
    window.sessionStorage.setItem('utp:pendingVote', 'not json');
    expect(takePendingVote(2)).toBeNull();
  });
});

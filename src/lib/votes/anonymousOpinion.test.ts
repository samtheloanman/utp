import { describe, it, expect, beforeEach } from 'vitest';
import {
  ANONYMOUS_OPINION_LABEL,
  checkAnonymousRateLimit,
  computeAnonymousVoterHash,
  extractClientIp,
  generateBallotSalt,
  normalizeIpAddress,
  parseAnonymousBallotKey,
  parseAnonymousVoteInput,
  resetAnonymousRateLimitForTests,
} from './anonymousOpinion';

describe('anonymousOpinion crypto & validation', () => {
  beforeEach(() => {
    resetAnonymousRateLimitForTests();
  });

  describe('normalizeIpAddress & extractClientIp', () => {
    it('normalizes IPv4 addresses and strips optional port', () => {
      expect(normalizeIpAddress('203.0.113.42')).toBe('203.0.113.42');
      expect(normalizeIpAddress(' 203.0.113.42:54321 ')).toBe('203.0.113.42');
    });

    it('canonicalizes IPv6 representations to the same normalized string', () => {
      const a = normalizeIpAddress('2001:db8::1');
      const b = normalizeIpAddress('2001:0DB8:0000:0000:0000:0000:0000:0001');
      const c = normalizeIpAddress('[2001:db8::1]:443');
      expect(a).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
      expect(b).toBe(a);
      expect(c).toBe(a);
    });

    it('unwraps IPv4-mapped IPv6 addresses to IPv4', () => {
      expect(normalizeIpAddress('::ffff:203.0.113.9')).toBe('203.0.113.9');
      expect(normalizeIpAddress('::FFFF:cb00:7109')).toBe('203.0.113.9');
    });

    it('rejects missing, unknown, or malformed IPs cleanly', () => {
      expect(normalizeIpAddress('')).toBeNull();
      expect(normalizeIpAddress('unknown')).toBeNull();
      expect(normalizeIpAddress('999.999.999.999')).toBeNull();
      expect(normalizeIpAddress('not-an-ip')).toBeNull();
      expect(extractClientIp(new Headers())).toBeNull();
      expect(extractClientIp(new Headers({ 'x-forwarded-for': 'unknown, garbage' }))).toBeNull();
    });

    it('extracts client IP from x-forwarded-for first hop, then x-real-ip, and never from cf-connecting-ip', () => {
      const cf = new Headers({
        'cf-connecting-ip': '198.51.100.7',
        'x-forwarded-for': '203.0.113.1, 10.0.0.1',
        'x-real-ip': '192.0.2.5',
      });
      expect(extractClientIp(cf)).toBe('203.0.113.1');
      expect(extractClientIp(new Headers({ 'cf-connecting-ip': '198.51.100.7' }))).toBeNull();

      const xff = new Headers({
        'x-forwarded-for': ' 203.0.113.1 , 10.0.0.1 ',
        'x-real-ip': '192.0.2.5',
      });
      expect(extractClientIp(xff)).toBe('203.0.113.1');

      const real = new Headers({ 'x-real-ip': '192.0.2.5' });
      expect(extractClientIp(real)).toBe('192.0.2.5');
    });
  });

  describe('generateBallotSalt & computeAnonymousVoterHash', () => {
    const pepper = 'test-server-pepper-at-least-16-chars';

    it('generates unique 256-bit hex salts', () => {
      const s1 = generateBallotSalt();
      const s2 = generateBallotSalt();
      expect(s1).toMatch(/^[0-9a-f]{64}$/);
      expect(s2).toMatch(/^[0-9a-f]{64}$/);
      expect(s1).not.toBe(s2);
    });

    it('produces identical hash for same IP + same ballot salt and distinct hash for different ballot salt', () => {
      const saltA = generateBallotSalt();
      const saltB = generateBallotSalt();
      const ip = '203.0.113.42';

      const h1 = computeAnonymousVoterHash({ normalizedIp: ip, perBallotSalt: saltA, serverPepper: pepper });
      const h2 = computeAnonymousVoterHash({ normalizedIp: ip, perBallotSalt: saltA, serverPepper: pepper });
      const hOtherBallot = computeAnonymousVoterHash({ normalizedIp: ip, perBallotSalt: saltB, serverPepper: pepper });
      const hOtherIp = computeAnonymousVoterHash({
        normalizedIp: '203.0.113.43',
        perBallotSalt: saltA,
        serverPepper: pepper,
      });

      expect(h1).toMatch(/^[0-9a-f]{64}$/);
      expect(h1).toBe(h2);
      expect(h1).not.toBe(hOtherBallot);
      expect(h1).not.toBe(hOtherIp);
      expect(h1).not.toContain(ip);
      expect(h1).not.toContain('203');
    });

    it('throws when pepper or salt is missing/invalid', () => {
      const salt = generateBallotSalt();
      expect(() =>
        computeAnonymousVoterHash({ normalizedIp: '203.0.113.1', perBallotSalt: salt, serverPepper: '' }),
      ).toThrow();
      expect(() =>
        computeAnonymousVoterHash({ normalizedIp: '203.0.113.1', perBallotSalt: 'short', serverPepper: pepper }),
      ).toThrow();
    });
  });

  describe('parseAnonymousVoteInput & parseAnonymousBallotKey', () => {
    it('accepts valid ballotKey and choice', () => {
      const res = parseAnonymousVoteInput({ ballotKey: 'housing-2026', choice: 'Yes' });
      expect(res).toEqual({ ok: true, ballotKey: 'housing-2026', choice: 'yes' });
      expect(parseAnonymousBallotKey('3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f')).toBe(
        '3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f',
      );
    });

    it('rejects empty, malformed, or unknown fields', () => {
      expect(parseAnonymousVoteInput(null).ok).toBe(false);
      expect(parseAnonymousVoteInput([]).ok).toBe(false);
      expect(parseAnonymousVoteInput({ ballotKey: '', choice: 'yes' }).ok).toBe(false);
      expect(parseAnonymousVoteInput({ ballotKey: 'valid', choice: '' }).ok).toBe(false);
      expect(parseAnonymousVoteInput({ ballotKey: 'valid', choice: 'yes', ip: '1.2.3.4' }).ok).toBe(false);
      expect(parseAnonymousVoteInput({ ballotKey: '../etc/passwd', choice: 'yes' }).ok).toBe(false);
      expect(parseAnonymousVoteInput({ ballotKey: 'valid', choice: 'bad choice!' }).ok).toBe(false);
      expect(parseAnonymousBallotKey('bad key with spaces')).toBeNull();
    });
  });

  describe('checkAnonymousRateLimit', () => {
    it('allows requests under limit and blocks over limit with retryAfterSeconds', () => {
      const pepper = 'test-server-pepper-at-least-16-chars';
      const now = 1_700_000_000_000;
      for (let i = 0; i < 3; i++) {
        expect(checkAnonymousRateLimit('203.0.113.8', pepper, { maxRequests: 3, windowMs: 60_000, nowMs: now + i })).toEqual({
          allowed: true,
        });
      }
      const blocked = checkAnonymousRateLimit('203.0.113.8', pepper, {
        maxRequests: 3,
        windowMs: 60_000,
        nowMs: now + 1000,
      });
      expect(blocked.allowed).toBe(false);
      if (!blocked.allowed) {
        expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
      }
      // After window elapses, requests are allowed again.
      expect(
        checkAnonymousRateLimit('203.0.113.8', pepper, { maxRequests: 3, windowMs: 60_000, nowMs: now + 61_000 }),
      ).toEqual({ allowed: true });
    });

    it('exposes the non-binding unrewarded label', () => {
      expect(ANONYMOUS_OPINION_LABEL).toBe('Anonymous opinion (non-binding, unrewarded)');
    });
  });
});

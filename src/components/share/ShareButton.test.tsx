import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShareButton, buildCanonicalIssueUrl } from './ShareButton';

describe('buildCanonicalIssueUrl', () => {
  it('builds canonical /issue/:id URL without query or OAuth params', () => {
    const url = buildCanonicalIssueUrl('abc-123', 'https://unitingthepeople.org/');
    expect(url).toBe('https://unitingthepeople.org/issue/abc-123');
    expect(url).not.toContain('?');
    expect(url).not.toContain('code=');
  });
});

describe('ShareButton', () => {
  const originalShare = navigator.share;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
  });

  it('uses navigator.share with canonical URL when available', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <ShareButton
        issueId="issue-42"
        title="Global AI Safety"
        baseUrl="https://unitingthepeople.org"
      />,
    );

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledWith({
        title: 'Global AI Safety',
        url: 'https://unitingthepeople.org/issue/issue-42',
      });
    });
    expect(writeTextMock).not.toHaveBeenCalled();
    expect(screen.getByText('Share')).toBeInTheDocument();
  });

  it('ignores AbortError on navigator.share cancel and does not overwrite clipboard', async () => {
    const abortErr = Object.assign(new Error('Share canceled'), { name: 'AbortError' });
    const shareMock = vi.fn().mockRejectedValue(abortErr);
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <ShareButton
        issueId="issue-42"
        title="Global AI Safety"
        baseUrl="https://unitingthepeople.org"
      />,
    );

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(shareMock).toHaveBeenCalledTimes(1));
    expect(writeTextMock).not.toHaveBeenCalled();
    expect(screen.queryByText('Copied')).not.toBeInTheDocument();
  });

  it('falls back to clipboard and shows inline Copied label when navigator.share is absent', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <ShareButton
        issueId="issue-99"
        title="Housing Affordability"
        baseUrl="https://unitingthepeople.org"
      />,
    );

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('https://unitingthepeople.org/issue/issue-99');
    });
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });
});

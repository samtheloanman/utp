import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { HeroVideoReelSlider } from './HeroVideoReelSlider';

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

describe('HeroVideoReelSlider', () => {
  it('renders the 5-reel chapter scrubber starting on Reel 01 muted autoplay video', () => {
    render(<HeroVideoReelSlider ballotCount={24} totalVoices={1420} />);

    expect(screen.getByRole('tab', { name: /01.*How UtP Works/i }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /02.*AI & Power Grid/i }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText(/Compare all independent sides, verify primary records, and vote by cohort/i)).toBeTruthy();

    const video = document.querySelector('video') as HTMLVideoElement | null;
    expect(video).not.toBeNull();
    expect(video?.getAttribute('src')).toBe('/videos/reels/reel-01-how-it-works.mp4');
    expect(video?.muted).toBe(true);
  });

  it('advances reels via Skip / Next Reel and switches directly via chapter tab', () => {
    render(<HeroVideoReelSlider ballotCount={24} totalVoices={1420} />);

    fireEvent.click(screen.getByRole('button', { name: /Skip \/ Next Reel/i }));
    expect(screen.getByRole('tab', { name: /02.*AI & Power Grid/i }).getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('video')?.getAttribute('src')).toBe('/videos/reels/reel-02-ai-compute-grid.mp4');

    fireEvent.click(screen.getByRole('tab', { name: /04.*Middle East · IAEA/i }));
    expect(screen.getByRole('tab', { name: /04.*Middle East · IAEA/i }).getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('video')?.getAttribute('src')).toBe('/videos/reels/reel-04-middle-east-iaea.mp4');
  });

  it('toggles one-tap audio unmute and opens the timestamped YouTube Fair-Use source clip drawer', () => {
    render(<HeroVideoReelSlider ballotCount={24} totalVoices={1420} />);

    const unmuteBtn = screen.getByRole('button', { name: /Unmute Commentary/i });
    fireEvent.click(unmuteBtn);
    expect(screen.getByRole('button', { name: /Mute Commentary/i })).toBeTruthy();
    expect((document.querySelector('video') as HTMLVideoElement).muted).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Watch Source Clips/i }));
    const dialog = screen.getByRole('dialog', { name: /Fair-Use Timestamped Source Clips/i });
    expect(dialog.textContent).toContain('Lex Fridman Podcast');
    const iframe = dialog.querySelector('iframe');
    expect(iframe?.getAttribute('src')).toContain('https://www.youtube-nocookie.com/embed/Ghu6Od2nCuA');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Fair-Use Timestamped Source Clips/i })).toBeNull();
  });

  it('shows a graceful fallback when the hero video fails to load and preserves paused state across reel switch', () => {
    render(<HeroVideoReelSlider ballotCount={24} totalVoices={1420} />);
    const video = document.querySelector('video') as HTMLVideoElement;
    fireEvent.error(video);
    expect(screen.getByRole('status').textContent).toContain('failed to load');

    fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
    expect(screen.getByRole('button', { name: /^Resume$/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Skip \/ Next Reel/i }));
    const nextVideo = document.querySelector('video') as HTMLVideoElement;
    expect(nextVideo).not.toBeNull();
    expect(nextVideo.autoplay).toBe(false);
    expect(screen.getByRole('button', { name: /^Resume$/i })).toBeTruthy();
  });
});

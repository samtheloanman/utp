import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('@/lib/supabaseAuth/client', () => ({ createClient: () => ({ auth: { signInWithOAuth: vi.fn() } }) }));

import { Comments } from './Comments';

const P = '11111111-1111-4111-8111-111111111111';
const existing = [{ id: 'c1', body: '<img src=x onerror=alert(1)> hello', created_at: '2026-12-07T00:00:00Z', author_name: 'Member' }];

function mockApi(postStatus: number) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST'
      ? { ok: postStatus < 300, status: postStatus, json: async () => ({}) }
      : { ok: true, status: 200, json: async () => ({ comments: existing }) },
  );
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe('Comments', () => {
  afterEach(cleanup);

  it('renders comment text as text, never as markup', async () => {
    mockApi(201);
    render(<Comments proposalId={P} />);
    expect(await screen.findByText('<img src=x onerror=alert(1)> hello')).toBeTruthy();
    expect(document.querySelector('.comment img')).toBeNull();
  });

  it('posts a trimmed comment and reloads the thread', async () => {
    const fetchMock = mockApi(201);
    render(<Comments proposalId={P} />);
    await screen.findByText(/hello/);
    fireEvent.change(screen.getByLabelText('Add a comment'), { target: { value: '  My view  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([, i]) => !i?.method)).toHaveLength(2));
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({ proposalId: P, body: 'My view' });
  });

  it('asks a signed-out visitor to sign in and keeps their draft', async () => {
    mockApi(401);
    render(<Comments proposalId={P} />);
    await screen.findByText(/hello/);
    const box = screen.getByLabelText('Add a comment') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Keep me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    expect((await screen.findByRole('dialog')).textContent).toContain('Sign in to join the discussion');
    expect(box.value).toBe('Keep me');
  });

  it('says so when the rate limit is hit', async () => {
    mockApi(429);
    render(<Comments proposalId={P} />);
    await screen.findByText(/hello/);
    fireEvent.change(screen.getByLabelText('Add a comment'), { target: { value: 'Again' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    expect((await screen.findByRole('alert')).textContent).toContain('too often');
  });
});

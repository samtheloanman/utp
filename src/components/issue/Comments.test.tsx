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

  it('supports storyId threads, 1-level plain-text replies with cursor paging, and cursor paging past 200 comments', async () => {
    const storyId = '22222222-2222-4222-8222-222222222222';
    const page1 = Array.from({ length: 200 }, (_, i) => ({
      id: `sc-${i + 1}`,
      parent_id: null,
      body: i === 0 ? 'Lead story comment #1' : `Story comment #${i + 1}`,
      created_at: '2026-12-28T10:00:00Z',
      author_name: `Reader ${i + 1}`,
      reply_count: i === 0 ? 2 : 0,
    }));
    const page2 = Array.from({ length: 35 }, (_, i) => ({
      id: `sc-${201 + i}`,
      parent_id: null,
      body: `Story comment #${201 + i}`,
      created_at: '2026-12-27T10:00:00Z',
      author_name: `Reader ${201 + i}`,
      reply_count: 0,
    }));
    const repliesPage1 = [
      {
        id: 'rep-1',
        parent_id: 'sc-1',
        body: '<script>alert(9)</script> Nested reply body',
        created_at: '2026-12-28T10:05:00Z',
        author_name: 'Responder',
        reply_count: 0,
      },
    ];
    const repliesPage2 = [
      {
        id: 'rep-2',
        parent_id: 'sc-1',
        body: 'Second page nested reply #51',
        created_at: '2026-12-28T10:06:00Z',
        author_name: 'Responder Two',
        reply_count: 0,
      },
    ];

    const cursorToken = '2026-12-28T10:00:00Z|00000000-0000-4000-8000-000000000200';
    const replyCursorToken = '2026-12-28T10:05:00Z|00000000-0000-4000-8000-000000000050';
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return { ok: true, status: 201, json: async () => ({ id: 'rep-3' }) };
      }
      if (url.includes('parentId=sc-1') && url.includes('cursor=')) {
        return { ok: true, status: 200, json: async () => ({ comments: repliesPage2, nextCursor: null }) };
      }
      if (url.includes('parentId=sc-1')) {
        return { ok: true, status: 200, json: async () => ({ comments: repliesPage1, nextCursor: replyCursorToken }) };
      }
      if (url.includes('cursor=')) {
        return { ok: true, status: 200, json: async () => ({ comments: page2, nextCursor: null }) };
      }
      return { ok: true, status: 200, json: async () => ({ comments: page1, nextCursor: cursorToken }) };
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const { container } = render(<Comments storyId={storyId} />);
    await screen.findByText('Lead story comment #1');
    expect(container.querySelectorAll('ul.comment-list > li.comment')).toHaveLength(200);

    // Avoid O(N) ARIA accessible-name scans across 400+ comment buttons in jsdom
    fireEvent.click(screen.getByText('Load more comments'));
    await screen.findByText('Story comment #235');
    expect(container.querySelectorAll('ul.comment-list > li.comment')).toHaveLength(235);
    expect(screen.queryByText('Load more comments')).toBeNull();

    // Expand 1-level replies, verify plain-text escaping, and paginate past first reply page
    fireEvent.click(screen.getByText('View 2 replies'));
    expect(await screen.findByText('<script>alert(9)</script> Nested reply body')).toBeTruthy();
    expect(container.querySelector('.comment script')).toBeNull();

    fireEvent.click(screen.getByText('Load more replies'));
    expect(await screen.findByText('Second page nested reply #51')).toBeTruthy();
    expect(screen.queryByText('Load more replies')).toBeNull();

    // Post a 1-level reply on sc-1
    const firstReplyTrigger = container.querySelector('ul.comment-list > li.comment button.comment-reply-trigger')!;
    fireEvent.click(firstReplyTrigger);
    fireEvent.change(screen.getByLabelText('Reply to Reader 1'), { target: { value: '  Direct cited reply  ' } });
    fireEvent.click(screen.getByText('Post reply'));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true),
    );
    const postCall = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(postCall[1]!.body as string)).toEqual({
      storyId,
      parentId: 'sc-1',
      body: 'Direct cited reply',
    });
  });
});

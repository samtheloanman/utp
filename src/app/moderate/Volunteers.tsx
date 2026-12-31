import { useEffect, useState } from 'react';

interface Signup { id: string; email: string; track: string; school: string | null; created_at: string }

export function Volunteers() {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ items: Signup[]; more: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    async function load() {
      setResult(null);
      setFailed(false);
      try {
        const response = await fetch('/api/volunteer?page=' + page, {
          cache: 'no-store', signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error('Volunteer list unavailable');
        const data = await response.json();
        if (current) setResult(data);
      } catch {
        if (current) setFailed(true);
      }
    }
    void load();
    return () => { current = false; };
  }, [page]);

  return (
    <section className="comments">
      <h2>Volunteer signups</h2>
      {failed ? <p role="alert">Couldn’t load volunteer signups.</p> : !result && <p>Loading…</p>}
      {result?.items.length === 0 && <p>No signups yet.</p>}
      <ul className="comment-list">
        {result?.items.map(item => (
          <li className="py-3 wrap-anywhere" key={item.id}>
            <strong>{item.track}</strong> {item.school}
            <p>{item.email} · {new Date(item.created_at).toLocaleDateString()}</p>
          </li>
        ))}
      </ul>
      {page > 0 && <button className="btn" onClick={() => setPage(page - 1)}>Newer</button>}
      {result?.more && <button className="btn" onClick={() => setPage(page + 1)}>Older</button>}
    </section>
  );
}

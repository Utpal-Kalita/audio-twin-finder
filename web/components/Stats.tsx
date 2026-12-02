'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function Stats() {
  const [s, setS] = useState<{ posts: number; matches: number } | null>(null);
  useEffect(() => { api<{ posts: number; matches: number }>('/api/stats', { token: null }).then(setS).catch(() => {}); }, []);
  if (!s || s.posts === 0) return <p className="hero-count" aria-live="polite" />;
  const n = (x: number) => x.toLocaleString();
  return (
    <p className="hero-count" aria-live="polite">
      <strong>{n(s.posts)}</strong> cards posted · <strong>{n(s.matches)}</strong> twins found so far
    </p>
  );
}

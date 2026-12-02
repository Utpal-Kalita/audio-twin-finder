'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, getToken, type MeResponse } from '@/lib/api';
import { ArrowRight } from './Icons';

// Site-wide nudge: if this browser holds a card with something waiting, say so on every page
// and in the tab title. Reads only the visitor's own card.
export function MatchBanner() {
  const path = usePathname();
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken() || path?.startsWith('/me')) { setMsg(null); return; }
    let alive = true;
    api<MeResponse>('/api/me').then((me) => {
      const m = me.match;
      let text: string | null = null;
      if (m?.state === 'candidate' && !m.waitingForThem && !(m.kind === 'similar' && m.requestedByMe)) text = m.kind === 'similar' ? `Someone ${m.percent}% compatible wants to connect.` : 'We may have found your Audio Twin.';
      else if (m?.state === 'confirmed' && !m.myHandle) text = 'You found your Audio Twin. Say hi?';
      else if (m?.state === 'confirmed' && m.theirHandle) text = 'Your Audio Twin said hi.';
      if (alive) setMsg(text);
    }).catch(() => {});
    return () => { alive = false; };
  }, [path]);

  useEffect(() => {
    if (!msg) return;
    const base = document.title.replace(/^\(1\) /, '');
    document.title = `(1) ${base}`;
    return () => { document.title = base; };
  }, [msg]);

  if (!msg) return null;
  return (
    <Link href="/me/" className="match-banner" role="status">
      <span className="ping" aria-hidden />
      <span>{msg}</span>
      <span className="go">Open my card <ArrowRight /></span>
    </Link>
  );
}

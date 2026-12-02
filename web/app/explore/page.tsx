'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Footer, TopBar } from '@/components/Chrome';
import { Alert, ArrowRight, Check, EyeOff, Info } from '@/components/Icons';
import { api, getToken, type ExploreItem, type MeResponse } from '@/lib/api';
import { cap, countryName } from '@/lib/constants';

// Taste Explorer: opt-in, taste-only. See prd.md §6.12.

function TasteEditor({ me, onSaved }: { me: MeResponse; onSaved: () => void }) {
  const pad = (xs: string[]) => [...xs.map(cap), '', '', '', '', ''].slice(0, 5);
  const [artists, setArtists] = useState(pad(me.taste.artists));
  const [songs, setSongs] = useState(pad(me.taste.songs));
  const [err, setErr] = useState<string | null>(null);
  const list = (vals: string[], set: (v: string[]) => void, label: string) => (
    <fieldset className="field">
      <legend>{label}</legend>
      <ol className="top5">
        {vals.map((v, i) => (
          <li key={i}><input className="input" aria-label={`${label} ${i + 1}`} value={v} maxLength={120} onChange={(e) => { const n = [...vals]; n[i] = e.target.value; set(n); }} /></li>
        ))}
      </ol>
    </fieldset>
  );
  return (
    <form className="panel" onSubmit={async (e) => {
      e.preventDefault(); setErr(null);
      try { await api('/api/me/taste', { method: 'POST', body: { artists: artists.map((x) => x.trim()).filter(Boolean), songs: songs.map((x) => x.trim()).filter(Boolean) } }); onSaved(); }
      catch (er) { setErr((er as Error).message); }
    }}>
      <p className="label">Your Wrapped top 5</p>
      <div className="grid2">{list(artists, setArtists, 'Top artists')}{list(songs, setSongs, 'Top songs')}</div>
      {err && <p className="error" role="alert"><Alert />{err}</p>}
      <div><button className="btn" type="submit">Save my top 5</button></div>
    </form>
  );
}

export default function ExplorePage() {
  const [me, setMe] = useState<MeResponse | null | 'none'>(null);
  const [items, setItems] = useState<ExploreItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if (!getToken()) { setMe('none'); return; }
    try {
      const m = await api<MeResponse>('/api/me');
      setMe(m);
      if (m.explore && (m.taste.artists.length || m.taste.songs.length)) {
        const r = await api<{ total: number; items: ExploreItem[] }>('/api/explore');
        setItems(r.items); setTotal(r.total);
      } else setItems(null);
    } catch (e) {
      if ((e as { status?: number }).status === 401) setMe('none'); else setError((e as Error).message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function toggle(optIn: boolean) {
    try { await api('/api/me/explore', { method: 'POST', body: { optIn } }); await load(); } catch (e) { setError((e as Error).message); }
  }

  const hasTaste = me && me !== 'none' && (me.taste.artists.length + me.taste.songs.length > 0);

  return (
    <>
      <TopBar />
      <main className="wrap flow">
        <h1>Explore listeners</h1>
        <p className="sub">See who in the world shares your music taste, while you wait for your twin. Only music taste, only from people who chose to share it.</p>
        {error && <p className="error" role="alert" style={{ marginTop: 'var(--s-5)' }}><Alert />{error}</p>}

        {me === null && <p className="note" style={{ marginTop: 'var(--s-6)' }}>Loading…</p>}

        {me === 'none' && (
          <div className="panel">
            <p>Explore is for people who&rsquo;ve posted their twin card. Post yours (about a minute), then come back.</p>
            <div><Link href="/post/" className="btn">Post my twin card <ArrowRight /></Link></div>
          </div>
        )}

        {me && me !== 'none' && (!hasTaste || editing) && (
          <>
            <p className="callout" style={{ marginTop: 'var(--s-6)' }}><Info /><span>{hasTaste ? 'Update your top 5.' : 'Add your top artists or songs from Wrapped to use Explore.'}</span></p>
            <TasteEditor me={me} onSaved={() => { setEditing(false); load(); }} />
          </>
        )}

        {me && me !== 'none' && hasTaste && !me.explore && !editing && (
          <div className="panel" style={{ gap: 'var(--s-5)' }}>
            <h2 style={{ fontSize: '1.75rem' }}>Share your taste to explore</h2>
            <p>Explore is off unless you turn it on, and you can only browse while you&rsquo;re listed too, so it&rsquo;s fair both ways.</p>
            <ul className="explain">
              <li><Check /><span><b>Others see:</b> an alias, your country, your top 5 artists and songs, and how much your taste overlaps.</span></li>
              <li><EyeOff /><span><b>Never shown:</b> your city, age, star sign, listening time, join date, email, handle or anything from your twin card.</span></li>
            </ul>
            <div className="hero-actions" style={{ marginTop: 0 }}>
              <button className="btn" onClick={() => toggle(true)}>Turn on Explore <ArrowRight /></button>
              <button className="btn ghost" onClick={() => setEditing(true)}>Edit my top 5 first</button>
            </div>
          </div>
        )}

        {me && me !== 'none' && me.explore && items && !editing && (
          <>
            <div className="explore-bar">
              <span className="note">{total === 0 ? 'Nobody else has shared their taste yet. You’re first!' : `${total.toLocaleString()} ${total === 1 ? 'listener' : 'listeners'} sharing their taste, most similar first.`}</span>
              <span className="row" style={{ flex: 'none', gap: 8 }}>
                <button className="btn ghost small" onClick={() => setEditing(true)}>Edit my top 5</button>
                <button className="btn ghost small" onClick={() => toggle(false)}>Hide me</button>
              </span>
            </div>
            <div className="explore-grid">
              {items.map((it) => (
                <article className="listener" key={it.alias + it.country}>
                  <header>
                    <div><b>{it.alias}</b><span>{countryName(it.country)}</span></div>
                    <p className="lpct">{it.percent}%<small>taste match</small></p>
                  </header>
                  {it.artists.length > 0 && <><p className="k">Top artists</p><ol>{it.artists.map((a) => <li key={a} className={me.taste.artists.includes(a) ? 'shared' : ''}><span>{cap(a)}</span></li>)}</ol></>}
                  {it.songs.length > 0 && <><p className="k">Top songs</p><ol>{it.songs.map((a) => <li key={a} className={me.taste.songs.includes(a) ? 'shared' : ''}><span>{cap(a)}</span></li>)}</ol></>}
                </article>
              ))}
            </div>
            <p className="note" style={{ marginTop: 'var(--s-5)' }}>Highlighted names are in your top 5 too. Taste match is a guide, not a probability. Your Audio Twin is still found separately, through your twin card.</p>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}

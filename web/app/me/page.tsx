'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Footer, TopBar } from '@/components/Chrome';
import { Alert, ArrowRight, Check, Handshake, Info, Tilde, Trash } from '@/components/Icons';
import { TwinCard } from '@/components/TwinCard';
import { api, getToken, setToken, type MeResponse, type PersonOut } from '@/lib/api';
import { EMAIL_ENABLED, MONTHS, cap, countryName, listenLabel } from '@/lib/constants';

type Load = { kind: 'loading' } | { kind: 'signed-out' } | { kind: 'ready'; me: MeResponse } | { kind: 'deleted' };

export default function MePage() {
  const [state, setState] = useState<Load>({ kind: 'loading' });
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const me = await api<MeResponse>('/api/me');
      setState({ kind: 'ready', me });
    } catch (e) {
      const err = e as { status?: number; message: string };
      if (err.status === 401) { setToken(null); setState({ kind: 'signed-out' }); }
      else setError(err.message);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const t = hash.get('t');
      const magic = hash.get('magic');
      setFresh(new URLSearchParams(window.location.search).has('new'));
      if (t) setToken(t);
      if (magic) {
        try {
          const r = await api<{ token: string }>('/api/auth/magic', { method: 'POST', body: { token: magic }, token: null });
          setToken(r.token);
        } catch (e) { setError((e as Error).message); }
      }
      const tok = getToken();
      // Keep the private link visible for bookmarking, but out of the address bar history.
      if (tok) setLink(`${window.location.origin}/me/#t=${tok}`);
      if (window.location.hash) history.replaceState(null, '', window.location.pathname);
      if (!tok) { setState({ kind: 'signed-out' }); return; }
      await load();
    })();
  }, [load]);

  async function act(path: string, body?: unknown, method = 'POST') {
    setError(null);
    try { await api(path, { method, body }); await load(); } catch (e) { setError((e as Error).message); }
  }

  return (
    <>
      <TopBar />
      <main className="wrap flow">
        {error && <p className="error" role="alert"><Alert />{error}</p>}
        {state.kind === 'loading' && <p className="note" aria-live="polite">Loading your card…</p>}
        {state.kind === 'signed-out' && <SignedOut />}
        {state.kind === 'deleted' && (
          <div className="status-hero paused">
            <h1>Gone. Completely.</h1>
            <p>Your card and everything linked to it has been deleted. Thanks for trying Audio Twin Finder.</p>
            <div><Link className="btn" href="/">Back to the start</Link></div>
          </div>
        )}
        {state.kind === 'ready' && (
          <Ready me={state.me} fresh={fresh} link={link} act={act}
            onDeleted={() => { setToken(null); setState({ kind: 'deleted' }); }} />
        )}
      </main>
      <Footer />
    </>
  );
}

function SignedOut() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <h1>Find your card again</h1>
      <p className="sub">Open the private link you bookmarked{EMAIL_ENABLED ? ', or enter the email you posted with and we’ll send a new link.' : '.'}</p>
      {EMAIL_ENABLED && <form className="panel" onSubmit={async (e) => {
        e.preventDefault();
        try { const r = await api<{ message: string }>('/api/auth/link', { method: 'POST', body: { email }, token: null }); setMsg(r.message); }
        catch (er) { setMsg((er as Error).message); }
      }}>
        <div className="field">
          <label htmlFor="e">Email</label>
          <input id="e" type="email" className="input" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div><button className="btn" type="submit">Send me a link</button></div>
        {msg && <p className="note" role="status">{msg}</p>}
      </form>}
      <p className="note" style={{ marginTop: 'var(--s-5)' }}>Lost your link? You can <Link href="/post/">post a new card</Link>. The old one expires with everything else.</p>
    </>
  );
}

function Ready({ me, fresh, link, act, onDeleted }: { me: MeResponse; fresh: boolean; link: string | null; act: (p: string, b?: unknown, m?: string) => Promise<void>; onDeleted: () => void }) {
  const m = me.match;
  return (
    <>
      {me.status === 'pending_verify' && (
        <div className="status-hero waiting">
          <h1>Check your inbox.</h1>
          <p>We sent a link to activate your card. It works for 15 minutes. Your card starts listening for your twin once you click it.</p>
        </div>
      )}
      {me.status === 'active' && (
        <div className="status-hero listening">
          <div className="eq" aria-hidden><i /><i /><i /><i /></div>
          <h1>{fresh ? 'Your card is live.' : 'Still listening.'}</h1>
          <p>We&rsquo;re waiting for a card that points back at yours. {me.hasEmail ? 'We’ll email you the moment it does.' : 'Check back here; there’s no email on this card.'}</p>
        </div>
      )}
      {me.status === 'paused' && (
        <div className="status-hero paused">
          <h1>Paused.</h1>
          <p>Your card is hidden from matching until you resume it.</p>
        </div>
      )}
      {m?.state === 'candidate' && <GiftQuestion m={m} act={act} />}
      {m?.state === 'confirmed' && <Confirmed me={me} act={act} />}

      {link && !me.hasEmail && (
        <div className="callout" style={{ marginTop: 'var(--s-5)' }}>
          <Info />
          <span><b>Bookmark this private link.</b> It&rsquo;s the only way back to your card, and anyone with it can manage your card, so keep it to yourself.<br />
            <code style={{ wordBreak: 'break-all', color: 'var(--text)' }}>{link}</code></span>
        </div>
      )}

      <h2 style={{ fontSize: '1.75rem', marginTop: 'var(--s-8)' }}>Your card</h2>
      <div className="pair" style={{ marginTop: 'var(--s-4)' }}>
        <TwinCard who="Your card says (your twin)" data={me.twin} tone="tangerine" />
        <TwinCard who="About you" data={me.self} tone="lilac" />
      </div>
      <Manage me={me} act={act} onDeleted={onDeleted} />
    </>
  );
}

function GiftQuestion({ m, act }: { m: NonNullable<MeResponse['match']>; act: (p: string, b?: unknown) => Promise<void> }) {
  if (m.waitingForThem) {
    return (
      <div className="status-hero waiting">
        <h1>You said yes. Now it&rsquo;s their turn.</h1>
        <p>We&rsquo;re waiting for your possible twin to answer the same question. Nothing about either of you is shown until they do.</p>
      </div>
    );
  }
  return (
    <section className="status-hero found gift-q" aria-labelledby="gq">
      <h1 id="gq">We may have found your twin.</h1>
      <p>Before we show anything, one question. Their card gave them this gift song, picked from <b>your</b> top tracks:</p>
      <div className="song" style={{ color: 'var(--text)' }}>
        <span className="disc" aria-hidden />
        <div><b>{m.giftFromTheirCard.song}</b><span>{m.giftFromTheirCard.artist}</span></div>
      </div>
      <p>Is it one of your top songs this year? If you&rsquo;re not sure, check your Wrapped top songs first.</p>
      <div className="hero-actions" style={{ marginTop: 0 }}>
        <button className="btn on-color" onClick={() => act('/api/match/gift', { answer: 'yes' })}><Check /> Yes, that&rsquo;s mine</button>
        <button className="btn on-color" style={{ background: 'transparent', color: 'var(--on-bright)', boxShadow: 'inset 0 0 0 2px var(--on-bright)' }} onClick={() => act('/api/match/gift', { answer: 'no' })}>No, not my song</button>
      </div>
    </section>
  );
}

function fmtJoin(p: PersonOut) { return p.joinMonth ? `${MONTHS[p.joinMonth - 1]} ${p.joinYear}` : String(p.joinYear); }

function Confirmed({ me, act }: { me: MeResponse; act: (p: string, b?: unknown) => Promise<void> }) {
  const m = me.match!;
  const them = m.them!;
  const card = me.twin;
  const [handle, setHandle] = useState('');
  const rows: [string, string, string, 'exact' | 'soft'][] = [
    ['City', `${cap(card.city)}, ${countryName(card.country)}`, `${cap(them.city)}, ${countryName(them.country)}`, 'exact'],
    ['Age', String(card.age), String(them.age), card.age === them.age ? 'exact' : 'soft'],
    ['Sign', cap(card.sign), cap(them.sign), 'exact'],
    ['Listens', listenLabel(card.listenTime), listenLabel(them.listenTime), card.listenTime === them.listenTime ? 'exact' : 'soft'],
    ['Joined', fmtJoin(card), fmtJoin(them), card.joinMonth === them.joinMonth ? 'exact' : 'soft'],
  ];
  return (
    <section className="reveal" aria-labelledby="found">
      <div className="status-hero found">
        <h1 id="found">It&rsquo;s them. You found your Audio Twin.</h1>
        <p>You both recognised your gift songs. Here&rsquo;s how your card lines up with what they told us.</p>
      </div>
      <div className="compare" role="table" aria-label="Your card compared with your twin">
        <div className="crow head" role="row"><span role="columnheader">Your card said</span><span role="columnheader" className="visually-hidden">Match</span><span role="columnheader" className="right">They said</span></div>
        {rows.map(([k, a, b, kind]) => (
          <div className="crow" role="row" key={k}>
            <span role="cell"><span className="k">{k}</span><span className="v">{a}</span></span>
            <span role="cell" className={`tick ${kind === 'soft' ? 'soft' : ''}`} aria-label={kind === 'exact' ? 'matches' : 'close match'}>{kind === 'exact' ? <Check /> : <Tilde />}</span>
            <span role="cell" className="right"><span className="k">{k}</span><span className="v">{b}</span></span>
          </div>
        ))}
      </div>

      <div className="panel" style={{ marginTop: 'var(--s-6)' }}>
        {m.theirHandle ? (
          <>
            <p className="label">Your twin says hi. Find them at</p>
            <p className="handle-out">{m.theirHandle}</p>
            <p className="note">You shared: <b>{m.myHandle}</b>. Be kind, and keep it about the music to start.</p>
          </>
        ) : m.myHandle === 'DECLINED' ? (
          <p>You chose not to share a handle. That&rsquo;s completely fine. The match stays here until the site closes.</p>
        ) : m.myHandle ? (
          <>
            <h2 style={{ fontSize: '1.75rem' }}><Handshake width={28} height={28} style={{ display: 'inline', verticalAlign: '-4px' }} /> Shared. Waiting for them.</h2>
            <p className="note">You shared <b>{m.myHandle}</b>. {m.theyDeclined ? 'Your twin chose not to share a handle, so yours stays hidden from them.' : 'They’ll only see it if they share theirs too.'}</p>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); act('/api/match/handle', { handle }); }} style={{ display: 'grid', gap: 'var(--s-4)' }}>
            <h2 style={{ fontSize: '1.75rem' }}>Say hi?</h2>
            <p className="note">Share a handle (Instagram, Discord, anything). Your twin sees it only if they share one too.</p>
            <div className="field">
              <label htmlFor="h">Your handle</label>
              <input id="h" className="input" placeholder="@yourname" value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={60} />
              <span className="hint">Use a username, never your phone number or address.</span>
            </div>
            <div className="hero-actions" style={{ marginTop: 0 }}>
              <button className="btn" type="submit" disabled={handle.trim().length < 2}>Share my handle <ArrowRight /></button>
              <button className="btn ghost" type="button" onClick={() => act('/api/match/handle', { decline: true })}>I&rsquo;d rather not</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function Manage({ me, act, onDeleted }: { me: MeResponse; act: (p: string, b?: unknown, m?: string) => Promise<void>; onDeleted: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('fake');
  return (
    <>
      <div className="manage">
        {me.match && <button className="btn ghost small" onClick={() => act('/api/match/reject')}>Not my twin</button>}
        {me.match && <button className="btn ghost small" onClick={() => setReporting((r) => !r)}>Report</button>}
        {me.status === 'active' && <button className="btn ghost small" onClick={() => act('/api/me/pause', { paused: true })}>Pause my card</button>}
        {me.status === 'paused' && <button className="btn small" onClick={() => act('/api/me/pause', { paused: false })}>Resume my card</button>}
        <button className="btn danger small" onClick={() => setConfirmDelete(true)}><Trash /> Delete my card</button>
      </div>
      {reporting && (
        <div className="confirm-row">
          <label htmlFor="rr" className="label">Why?</label>
          <select id="rr" className="input" style={{ width: 'auto', flex: 1 }} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="fake">Looks fake</option><option value="harassment">Harassment</option><option value="underage">Seems under 16</option><option value="other">Something else</option>
          </select>
          <button className="btn small" onClick={async () => { await act('/api/match/report', { reason }); setReporting(false); }}>Report and close match</button>
        </div>
      )}
      {confirmDelete && (
        <div className="confirm-row" role="group" aria-label="Confirm delete">
          <span style={{ flex: '1 1 240px' }}>Delete your card, any match and any handle you shared? This can&rsquo;t be undone.</span>
          <button className="btn small" style={{ background: 'var(--danger)' }} onClick={async () => { await act('/api/me', undefined, 'DELETE').catch(() => {}); onDeleted(); }}>Yes, delete everything</button>
          <button className="btn ghost small" onClick={() => setConfirmDelete(false)}>Keep it</button>
        </div>
      )}
      <p className="note" style={{ marginTop: 'var(--s-5)' }}>Your card is deleted automatically on {new Date(me.expiresAt).toLocaleDateString(undefined, { dateStyle: 'long' })}.</p>
    </>
  );
}

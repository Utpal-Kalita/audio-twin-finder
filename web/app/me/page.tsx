'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Footer, TopBar } from '@/components/Chrome';
import { Alert, ArrowRight, Check, Cross, Handshake, Info, Tilde, Trash } from '@/components/Icons';
import { TwinCard } from '@/components/TwinCard';
import { ShareCard, ShareSite } from '@/components/Share';
import { api, getToken, setToken, type MeResponse, type PersonOut, type SimilarItem } from '@/lib/api';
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
          <p>We sent a link to activate your card. It works for 60 minutes. It may land in your spam folder, so check there too and mark it &ldquo;Not spam&rdquo;. Once you tap it, we&rsquo;ll show any close matches straight away, and email you when an exact twin or someone with similar taste turns up.</p>
        </div>
      )}
      {me.status === 'active' && <ActiveResult me={me} fresh={fresh} act={act} />}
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
      {me.status !== 'pending_verify' && <ShareCard me={me} />}
      <Manage me={me} act={act} onDeleted={onDeleted} />
    </>
  );
}

function GiftQuestion({ m, act }: { m: NonNullable<MeResponse['match']>; act: (p: string, b?: unknown) => Promise<void> }) {
  if (m.waitingForThem) {
    return (
      <div className="status-hero waiting">
        <h1>{m.kind === 'similar' ? `You asked someone ${m.percent}% compatible to connect.` : 'You said yes. Now it\u2019s their turn.'}</h1>
        <p>We&rsquo;re waiting for them to say yes. Nothing about either of you is shown until they do. You can cancel with &ldquo;Not my twin&rdquo; below.</p>
      </div>
    );
  }
  const yesNo = (yes: string, no: string) => (
    <div className="hero-actions" style={{ marginTop: 0 }}>
      <button className="btn on-color" onClick={() => act('/api/match/gift', { answer: 'yes' })}><Check /> {yes}</button>
      <button className="btn on-color" style={{ background: 'transparent', color: 'var(--on-bright)', boxShadow: 'inset 0 0 0 2px var(--on-bright)' }} onClick={() => act('/api/match/gift', { answer: 'no' })}>{no}</button>
    </div>
  );
  const shared = m.sharedArtists + m.sharedSongs;
  if (m.kind === 'similar' || !m.giftFromTheirCard) {
    return (
      <section className="status-hero found gift-q" aria-labelledby="gq">
        <h1 id="gq">{m.kind === 'similar' ? <>Someone <span style={{ fontVariantNumeric: 'tabular-nums' }}>{m.percent}%</span> compatible wants to connect.</> : 'We may have found your twin.'}</h1>
        <p>{m.kind === 'similar'
          ? 'Their card isn\u2019t an exact fit for you, but it\u2019s close.'
          : 'Their card points at you, and yours points at them.'}
          {shared > 0 && <> You also share <b>{shared}</b> of your top artists and songs.</>} Say yes to see what lined up. Nothing is shown unless you both agree.</p>
        {yesNo('Yes, show me', 'No thanks')}
      </section>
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
      {yesNo('Yes, that\u2019s mine', 'No, not my song')}
    </section>
  );
}

function fmtJoin(p: PersonOut) { return p.joinMonth ? `${MONTHS[p.joinMonth - 1]} ${p.joinYear}` : String(p.joinYear); }

function Confirmed({ me, act }: { me: MeResponse; act: (p: string, b?: unknown) => Promise<void> }) {
  const m = me.match!;
  const them = m.them!;
  const card = me.twin;
  const [handle, setHandle] = useState('');
  const rows: [string, string, string, 'exact' | 'soft' | 'miss'][] = [
    ['City', `${cap(card.city)}, ${countryName(card.country)}`, `${cap(them.city)}, ${countryName(them.country)}`, card.city === them.city && card.country === them.country ? 'exact' : 'miss'],
    ['Age', String(card.age), String(them.age), card.age === them.age ? 'exact' : Math.abs(card.age - them.age) <= 1 ? 'soft' : 'miss'],
    ['Sign', cap(card.sign), cap(them.sign), card.sign === them.sign ? 'exact' : 'miss'],
    ['Listens', listenLabel(card.listenTime), listenLabel(them.listenTime), card.listenTime === them.listenTime ? 'exact' : 'soft'],
    ['Joined', fmtJoin(card), fmtJoin(them), card.joinYear !== them.joinYear ? 'miss' : card.joinMonth === them.joinMonth ? 'exact' : 'soft'],
  ];
  return (
    <section className="reveal" aria-labelledby="found">
      <div className="status-hero found">
        <h1 id="found">{m.kind === 'similar' ? `You connected with someone ${m.percent}% compatible.` : 'It\u2019s them. You found your Audio Twin.'}</h1>
        <p>You both said yes. Here&rsquo;s how your card lines up with what they told us{m.sharedArtists + m.sharedSongs > 0 ? `, and you share ${m.sharedArtists} top ${m.sharedArtists === 1 ? 'artist' : 'artists'} and ${m.sharedSongs} top ${m.sharedSongs === 1 ? 'song' : 'songs'}` : ''}.</p>
      </div>
      <div className="compare" role="table" aria-label="Your card compared with your twin">
        <div className="crow head" role="row"><span role="columnheader">Your card said</span><span role="columnheader" className="visually-hidden">Match</span><span role="columnheader" className="right">They said</span></div>
        {rows.map(([k, a, b, kind]) => (
          <div className="crow" role="row" key={k}>
            <span role="cell"><span className="k">{k}</span><span className="v">{a}</span></span>
            <span role="cell" className={`tick ${kind}`} aria-label={kind === 'exact' ? 'matches' : kind === 'soft' ? 'close match' : 'different'}>{kind === 'exact' ? <Check /> : kind === 'soft' ? <Tilde /> : <Cross />}</span>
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
            <option value="fake">Looks fake</option><option value="harassment">Harassment</option><option value="underage">Seems under 18</option><option value="other">Something else</option>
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

const FIELD_LABELS: [keyof SimilarItem['fields'], string][] = [['city', 'City'], ['age', 'Age'], ['sign', 'Sign'], ['listenTime', 'Listening time'], ['joined', 'Join date']];


function ShareHunt() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };
  return (
    <section className="share-hunt" aria-label="Share the hunt">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/share-card.png" alt="Share card reading: My Audio Twin is still searching" width={1200} height={630} />
      <div>
        <h2>Still searching? Spread the word.</h2>
        <p className="note">The more people post their card, the better the chance your twin is one of them.</p>
        <div className="share-actions">
          <button className="btn small" type="button" onClick={copy}>{copied ? 'Link copied' : 'Copy site link'} <ArrowRight /></button>
          <a className="btn ghost small" href="/share-card.png" download="audio-twin-still-searching.png">Save the card</a>
        </div>
      </div>
    </section>
  );
}

function ActiveResult({ me, fresh, act }: { me: MeResponse; fresh: boolean; act: (p: string, b?: unknown) => Promise<void> }) {
  const [items, setItems] = useState<SimilarItem[] | null>(null);
  const [pool, setPool] = useState<{ eligible: number; best: number; threshold: number; waiting: number | null }>({ eligible: 0, best: 0, threshold: 60, waiting: null });
  useEffect(() => {
    api<{ items: SimilarItem[]; eligible: number; best: number; threshold: number }>('/api/similar')
      .then((r) => { setItems(r.items); setPool((p) => ({ ...p, eligible: r.eligible, best: r.best, threshold: r.threshold })); })
      .catch(() => setItems([]));
    api<{ waiting: number }>('/api/stats', { token: null }).then((r) => setPool((p) => ({ ...p, waiting: r.waiting }))).catch(() => {});
  }, []);
  const hasTaste = me.taste.artists.length + me.taste.songs.length > 0;
  const tell = me.hasEmail
    ? 'We\u2019ll email you the moment an exact twin or someone with similar music taste posts.'
    : 'There\u2019s no email on this card, so check back here every few days.';

  if (items === null) {
    return <div className="status-hero listening"><div className="eq" aria-hidden><i /><i /><i /><i /></div><h1>Checking every card…</h1></div>;
  }
  if (items.length === 0) {
    return (
      <>
        <div className="status-hero listening">
          <div className="eq" aria-hidden><i /><i /><i /><i /></div>
          <h1>{fresh ? 'Your twin hasn\u2019t arrived yet.' : 'No match yet.'}</h1>
          <p>
            {pool.eligible === 0
              ? 'You\u2019re early: there are no cards yet from listeners in other countries to compare with.'
              : `We compared your card with ${pool.eligible.toLocaleString()} ${pool.eligible === 1 ? 'listener' : 'listeners'} in other countries. Your closest so far is ${pool.best}% compatible, and we show matches from ${pool.threshold}%.`}
            {' '}{tell}
          </p>
          {pool.waiting != null && pool.waiting > 1 && (
            <p className="pool"><b className="pool-num">You&rsquo;re one of {pool.waiting.toLocaleString()} listeners waiting for their twin.</b></p>
          )}
          {!hasTaste && <p style={{ fontSize: '1rem' }}>Tip: your top 5 artists and songs help us spot close matches.</p>}
          <div className="hero-actions" style={{ marginTop: 'var(--s-2)' }}>
            <ShareSite label="Invite friends to raise your odds" />
          </div>
        </div>
        <ShareHunt />
      </>
    );
  }
  return (
    <>
      <div className="status-hero found">
        <h1>{items.length === 1 ? 'We found a close match.' : `We found ${items.length} close matches.`}</h1>
        <p>No exact twin yet, but {items.length === 1 ? 'this card nearly points' : 'these cards nearly point'} at yours. {me.hasEmail ? 'We\u2019ll still email you if your exact twin or someone with similar taste posts.' : 'Check back here for your exact twin.'}</p>
      </div>
      <section aria-label="Close matches">
        <p className="note" style={{ marginTop: 'var(--s-5)', maxWidth: '56ch' }}>The compatibility score ranks how well both cards describe each other (counting the weaker side) plus shared taste. It&rsquo;s a guide, not a probability. You only see the score and what lined up, and asking to connect reveals nothing unless they say yes too.</p>
        <div className="similar">
          {items.map((it) => (
            <article className="sim" key={it.ref} aria-label={`${it.percent}% compatibility`}>
              <p className="pct">{it.percent}%<small>compatibility</small></p>
              <ul>
                {FIELD_LABELS.map(([k, l]) => <li key={k} className={it.fields[k] ? 'yes' : ''}>{it.fields[k] ? <Check /> : <Cross />}{l}</li>)}
                <li className={it.sharedArtists ? 'yes' : ''}>{it.sharedArtists ? <Check /> : <Cross />}{it.sharedArtists} shared {it.sharedArtists === 1 ? 'artist' : 'artists'}</li>
                <li className={it.sharedSongs ? 'yes' : ''}>{it.sharedSongs ? <Check /> : <Cross />}{it.sharedSongs} shared {it.sharedSongs === 1 ? 'song' : 'songs'}</li>
              </ul>
              <div className="meter" aria-hidden><span style={{ width: `${it.percent}%` }} /></div>
              <button className="btn small" onClick={() => act('/api/similar/request', { ref: it.ref })}>Ask to connect <ArrowRight /></button>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

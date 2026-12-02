'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { TopBar } from '@/components/Chrome';
import { Alert, ArrowLeft, ArrowRight, Info, Lock } from '@/components/Icons';
import { api, setToken } from '@/lib/api';
import { ScreenshotReader, type ReadResult } from '@/components/ScreenshotReader';
import { LISTEN_TIMES, MONTHS, SIGNS, countries } from '@/lib/constants';

interface PersonForm { city: string; country: string; age: string; sign: string; listenTime: string; joinYear: string; joinMonth: string }
const emptyPerson: PersonForm = { city: '', country: '', age: '', sign: '', listenTime: '', joinYear: '', joinMonth: '' };

const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: thisYear - 2006 + 1 }, (_, i) => thisYear - i);

function validPerson(p: PersonForm): string | null {
  if (!p.city.trim()) return 'Add the city.';
  if (!p.country) return 'Pick the country.';
  const age = Number(p.age);
  if (!Number.isInteger(age) || age < 16 || age > 100) return 'Age must be a whole number from 16 to 100. Audio Twin Finder is for people 16 and over.';
  if (!p.sign) return 'Pick a star sign.';
  if (!p.listenTime) return 'Pick a listening time.';
  if (!p.joinYear) return 'Pick the year they joined Spotify.';
  return null;
}

function toApi(p: PersonForm) {
  return {
    city: p.city.trim(), country: p.country, age: Number(p.age), sign: p.sign, listenTime: p.listenTime,
    joinYear: Number(p.joinYear), joinMonth: p.joinMonth ? Number(p.joinMonth) : null,
  };
}

function PersonFields({ value, onChange, whose }: { value: PersonForm; onChange: (v: PersonForm) => void; whose: 'twin' | 'self' }) {
  const id = useId();
  const list = useMemo(() => countries(), []);
  const set = (k: keyof PersonForm) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const they = whose === 'twin';
  return (
    <>
      <div className="grid2">
        <div className="field">
          <label htmlFor={`${id}-city`}>{they ? 'Their city' : 'Your city'}</label>
          <input id={`${id}-city`} className="input" autoComplete="off" placeholder="e.g. São Paulo" value={value.city} onChange={set('city')} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-country`}>{they ? 'Their country' : 'Your country'}</label>
          <select id={`${id}-country`} className="input" value={value.country} onChange={set('country')}>
            <option value="">Choose…</option>
            {list.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </div>
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor={`${id}-age`}>{they ? 'Their age' : 'Your age'}</label>
          <input id={`${id}-age`} className="input" inputMode="numeric" pattern="[0-9]*" placeholder="e.g. 24" value={value.age} onChange={set('age')} maxLength={3} />
        </div>
        <div className="field">
          <span className="label" id={`${id}-join`}>{they ? 'Joined Spotify' : 'You joined Spotify'}</span>
          <div className="row" role="group" aria-labelledby={`${id}-join`}>
            <select aria-label="Month" className="input" value={value.joinMonth} onChange={set('joinMonth')}>
              <option value="">Month</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select aria-label="Year" className="input" value={value.joinYear} onChange={set('joinYear')}>
              <option value="">Year</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {!they && <span className="hint">Month is optional. Not sure? The year is enough. Your account page on Spotify shows it.</span>}
        </div>
      </div>
      <fieldset className="field">
        <legend>Star sign</legend>
        <div className="chips">
          {SIGNS.map((s) => (
            <label className="chip" key={s}><input type="radio" name={`${id}-sign`} value={s} checked={value.sign === s} onChange={set('sign')} /><span>{s}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>{they ? 'Usual listening time' : 'When you usually listen'}</legend>
        <div className="chips">
          {LISTEN_TIMES.map((l) => (
            <label className="chip" key={l.id}><input type="radio" name={`${id}-listen`} value={l.id} checked={value.listenTime === l.id} onChange={set('listenTime')} /><span>{l.label}</span></label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

function TasteFields({ artists, songs, setArtists, setSongs }: { artists: string[]; songs: string[]; setArtists: (v: string[]) => void; setSongs: (v: string[]) => void }) {
  const list = (vals: string[], set: (v: string[]) => void, label: string, ph: string) => (
    <fieldset className="field">
      <legend>{label}</legend>
      <ol className="top5">
        {vals.map((v, i) => (
          <li key={i}>
            <input className="input" aria-label={`${label} ${i + 1}`} placeholder={i === 0 ? ph : ''} value={v} maxLength={120}
              onChange={(e) => { const n = [...vals]; n[i] = e.target.value; set(n); }} />
          </li>
        ))}
      </ol>
    </fieldset>
  );
  return (
    <div className="taste">
      <div>
        <p className="label">Your Wrapped top 5 <span style={{ fontWeight: 500, color: 'var(--text-dim)' }}>(optional)</span></p>
        <p className="hint" style={{ color: 'var(--text-dim)', fontSize: '0.875rem', marginTop: 4 }}>From your own &ldquo;Your top artists&rdquo; and &ldquo;Your top songs&rdquo; slides. If there&rsquo;s no exact twin, shared taste helps us suggest close matches. Never shown to anyone.</p>
      </div>
      <div className="grid2">
        {list(artists, setArtists, 'Top artists', 'e.g. Zubeen Garg')}
        {list(songs, setSongs, 'Top songs', 'e.g. Sopunor Moromi')}
      </div>
    </div>
  );
}

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: { sitekey: string; callback: (t: string) => void; theme?: string }) => void } } }
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

function Turnstile({ onToken }: { onToken: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    const el = ref.current;
    const render = () => window.turnstile?.render(el, { sitekey: SITE_KEY, callback: onToken, theme: 'dark' });
    if (window.turnstile) { render(); return; }
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
  }, [onToken]);
  return SITE_KEY ? <div ref={ref} /> : null;
}

export default function PostPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [twin, setTwin] = useState<PersonForm>(emptyPerson);
  const [gift, setGift] = useState({ song: '', artist: '' });
  const [self, setSelf] = useState<PersonForm>(emptyPerson);
  const [artists, setArtists] = useState<string[]>(['', '', '', '', '']);
  const [songs, setSongs] = useState<string[]>(['', '', '', '', '']);
  const [email, setEmail] = useState('');
  const [noEmail, setNoEmail] = useState(false);
  const [consent, setConsent] = useState({ age16: false, purpose: false, reveal: false });
  const [turnstile, setTurnstile] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);

  useEffect(() => { top.current?.focus(); }, [step]);
  const [filled, setFilled] = useState<string | null>(null);

  function applyRead(r: ReadResult) {
    const got: string[] = [];
    if (r.twin) {
      const t = r.twin;
      const lower = t.countryName?.toLowerCase();
      const code = lower ? countries().find((c) => c.name.toLowerCase() === lower)?.code : undefined;
      setTwin((cur) => ({
        city: t.city ?? cur.city, country: code ?? cur.country, age: t.age ? String(t.age) : cur.age,
        sign: t.sign ?? cur.sign, listenTime: t.listenTime ?? cur.listenTime,
        joinYear: t.joinYear ? String(t.joinYear) : cur.joinYear, joinMonth: t.joinMonth ? String(t.joinMonth) : cur.joinMonth,
      }));
      got.push('your twin card');
    }
    const pad = (xs: string[]) => [...xs, '', '', '', '', ''].slice(0, 5);
    if (r.artists?.length) { setArtists(pad(r.artists)); got.push(`${r.artists.length} top artists`); }
    if (r.songs?.length) { setSongs(pad(r.songs)); got.push(`${r.songs.length} top songs`); }
    setFilled(got.length ? `Filled in ${got.join(', ')}. Please check each field.` : 'We couldn\u2019t read those. Try a sharper screenshot, or fill it in by hand.');
  }

  function next() {
    setError(null);
    if (step === 0) {
      const e = validPerson(twin) ?? (!!gift.song.trim() !== !!gift.artist.trim() ? 'Add both the gift song and its artist, or leave both empty.' : null);
      if (e) return setError(e);
    }
    if (step === 1) {
      const e = validPerson(self) ?? (self.country && self.country === twin.country ? 'Audio Twins live in different countries. Check your country and theirs.' : null);
      if (e) return setError(e);
    }
    setStep((s) => s + 1);
    window.scrollTo({ top: 0 });
  }

  async function submit() {
    setError(null);
    if (!consent.age16 || !consent.purpose || !consent.reveal) return setError('Please tick all three boxes to post your card.');
    if (!noEmail && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Add your email so we can tell you when your twin turns up, or choose to continue without one.');
    if (SITE_KEY && !turnstile) return setError('Please complete the quick bot check.');
    setBusy(true);
    try {
      const r = await api<{ token: string; status: string }>('/api/entries', {
        method: 'POST', token: null,
        body: { twin: { ...toApi(twin), giftSong: gift.song.trim(), giftArtist: gift.artist.trim() }, self: toApi(self), taste: { artists: artists.map((x) => x.trim()).filter(Boolean), songs: songs.map((x) => x.trim()).filter(Boolean) }, email: noEmail ? '' : email.trim(), consents: consent, turnstileToken: turnstile || undefined },
      });
      setToken(r.token);
      router.push(`/me/?new=1#t=${r.token}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const titles = ['What does your twin card say?', 'Now, about you.', 'Last step: your say-so.'];
  const subs = [
    'Copy it from the Audio Twin card in your Wrapped. This is what Spotify told you about your twin.',
    'Your twin’s card shows these same details about you. We use them so their card can find yours.',
    'Nothing is shown to anyone until you both agree. You can delete your card at any time.',
  ];

  return (
    <>
      <TopBar />
      <main className="wrap flow">
        <div className="progress" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className={i <= step ? 'on' : ''} />)}</div>
        <p className="note">Step {step + 1} of 3</p>
        <h1 ref={top} tabIndex={-1} style={{ outline: 'none', marginTop: 8 }}>{titles[step]}</h1>
        <p className="sub">{subs[step]}</p>

        <form onSubmit={(e) => { e.preventDefault(); step < 2 ? next() : submit(); }} noValidate>
          {step === 0 && <ScreenshotReader onRead={applyRead} />}
          {filled && step < 2 && <p className="callout" role="status" style={{ marginTop: 'var(--s-4)' }}><Info />{filled}</p>}
          {step === 0 && (
            <div className="panel tangerine">
              <PersonFields value={twin} onChange={setTwin} whose="twin" />
              <div className="grid2">
                <div className="field">
                  <label htmlFor="gs">Gift song <span style={{ fontWeight: 500, color: 'var(--text-dim)' }}>(if your card shows one)</span></label>
                  <input id="gs" className="input" placeholder="Song title" value={gift.song} onChange={(e) => setGift({ ...gift, song: e.target.value })} maxLength={120} />
                </div>
                <div className="field">
                  <label htmlFor="ga">Artist</label>
                  <input id="ga" className="input" placeholder="Artist" value={gift.artist} onChange={(e) => setGift({ ...gift, artist: e.target.value })} maxLength={120} />
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="panel lilac">
              <PersonFields value={self} onChange={setSelf} whose="self" />
              <TasteFields artists={artists} songs={songs} setArtists={setArtists} setSongs={setSongs} />
              <div className="callout"><Info /><span><b>Why we ask.</b> We only call it a match when your card describes them <i>and</i> their card describes you. That&rsquo;s how we keep strangers from being paired by mistake.</span></div>
            </div>
          )}

          {step === 2 && (
            <div className="panel">
              <label className="check"><input type="checkbox" checked={consent.age16} onChange={(e) => setConsent({ ...consent, age16: e.target.checked })} /><span>I&rsquo;m 16 or older.</span></label>
              <label className="check"><input type="checkbox" checked={consent.purpose} onChange={(e) => setConsent({ ...consent, purpose: e.target.checked })} /><span>My details are used only to find my twin, and I can delete them at any time.</span></label>
              <label className="check"><input type="checkbox" checked={consent.reveal} onChange={(e) => setConsent({ ...consent, reveal: e.target.checked })} /><span>If we match and we both confirm, my twin will see the details about me that matched (city, age, sign, listening time, join date).</span></label>
              {!noEmail ? (
                <div className="field">
                  <label htmlFor="em">Where should we tell you?</label>
                  <input id="em" type="email" className="input" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <span className="hint">Your twin might post days from now. We&rsquo;ll email you the moment they do, plus a link to get back to your card. Stored encrypted, never shown to anyone.</span>
                  <button type="button" className="linkbtn" style={{ justifySelf: 'start' }} onClick={() => { setNoEmail(true); setError(null); }}>Continue without email</button>
                </div>
              ) : (
                <div className="callout"><Info /><span><b>No email: you&rsquo;ll have to check back yourself.</b> We can&rsquo;t tell you when your twin turns up. Bookmark the private link you get next and open it every few days. <button type="button" className="linkbtn" style={{ minHeight: 0 }} onClick={() => setNoEmail(false)}>Add an email instead</button></span></div>
              )}
              <Turnstile onToken={setTurnstile} />
              <p className="note" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Lock width={18} height={18} /> Read the short <Link href="/privacy/">privacy notice</Link>.</p>
            </div>
          )}

          {error && <p className="error" role="alert" style={{ marginTop: 'var(--s-5)' }}><Alert />{error}</p>}

          <div className="actions">
            {step > 0 ? <button type="button" className="btn ghost" onClick={() => { setError(null); setStep(step - 1); }}><ArrowLeft /> Back</button> : <span />}
            <button type="submit" className="btn" disabled={busy}>
              {step < 2 ? <>Next <ArrowRight /></> : busy ? 'Posting…' : <>Post my card <ArrowRight /></>}
            </button>
          </div>
        </form>
      </main>
    </>
  );
}

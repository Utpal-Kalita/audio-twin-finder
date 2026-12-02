'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check } from './Icons';
import { cap, countryName } from '@/lib/constants';
import type { MeResponse } from '@/lib/api';

const SHARE_TEXT = 'Spotify paired you with an Audio Twin somewhere in the world. Find out if they’re looking for you too.';
const siteUrl = () => (typeof window !== 'undefined' ? window.location.origin : '');

/** Shares the site link only, never anyone's card details. */
export function ShareSite({ label = 'Invite friends' }: { label?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const data = { title: 'Audio Twin Finder', text: SHARE_TEXT, url: siteUrl() + '/' };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(`${data.text} ${data.url}`);
      setCopied(true); setTimeout(() => setCopied(false), 2500);
    } catch { /* user cancelled */ }
  }
  return (
    <button type="button" className="btn on-color" onClick={share}>
      {copied ? <><Check /> Link copied</> : <>{label} <ArrowRight /></>}
    </button>
  );
}

// ---------- shareable story card (1080x1920 PNG, drawn on the device) ----------

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
}

async function drawCard(me: MeResponse): Promise<Blob> {
  const QR = await import('qrcode');
  await Promise.all(['900 80px Figtree', '700 40px Figtree', '600 34px Figtree'].map((f) => document.fonts.load(f)));
  const W = 1080, H = 1920, P = 84;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const C = { ink: '#140f24', text: '#f5f1ff', dim: '#c9bfe6', tangerine: '#ff6b3d', lilac: '#b9a1ff', acid: '#e6ff55' };

  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  // two overlapping discs: the logo, scaled up as the backdrop
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = C.tangerine; ctx.beginPath(); ctx.arc(330, 330, 190, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.lilac; ctx.beginPath(); ctx.arc(750, 330, 190, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = C.text; ctx.font = '900 38px Figtree'; ctx.fillText('AUDIO TWIN FINDER', P, 110);

  ctx.fillStyle = C.text; ctx.font = '900 92px Figtree';
  let y = 660;
  ctx.save(); (ctx as unknown as { letterSpacing: string }).letterSpacing = '-3px';
  for (const l of wrap(ctx, 'Somewhere in the world, someone listens like me.', W - 2 * P)) { ctx.fillText(l, P, y); y += 96; }
  ctx.restore();

  // taste panel
  const artist = me.taste.artists[0] ? cap(me.taste.artists[0]) : null;
  const song = me.taste.songs[0] ? cap(me.taste.songs[0]) : null;
  y += 30;
  const rows: [string, string][] = [];
  if (artist) rows.push(['My top artist', artist]);
  if (song) rows.push(['My top song', song]);
  rows.push(['Listening from', countryName(me.self.country)]);
  const panelH = 70 + rows.length * 115;
  ctx.save(); ctx.translate(P, y); ctx.rotate(-0.025);
  roundRect(ctx, 0, 0, W - 2 * P, panelH, 44, C.tangerine);
  let ry = 100;
  for (const [k, v] of rows) {
    ctx.fillStyle = C.ink; ctx.font = '600 34px Figtree'; ctx.globalAlpha = 0.75; ctx.fillText(k, 56, ry); ctx.globalAlpha = 1;
    ctx.font = '900 54px Figtree'; ctx.fillText(wrap(ctx, v, W - 2 * P - 112)[0], 56, ry + 58);
    ry += 115;
  }
  ctx.restore();
  y += panelH + 28;

  // status pill
  const m = me.match;
  const status = m?.state === 'confirmed' ? `Audio Twin: found, ${m.percent}% compatible`
    : m ? 'Audio Twin: maybe found…' : 'Audio Twin: still searching…';
  ctx.font = '800 44px Figtree';
  const sw = Math.min(W - 2 * P, ctx.measureText(status).width + 96);
  roundRect(ctx, P, y, sw, 104, 52, C.lilac);
  ctx.fillStyle = C.ink; ctx.fillText(status, P + 48, y + 68);

  // call to action with QR
  const url = siteUrl() + '/';
  const boxY = H - 370;
  roundRect(ctx, P, boxY, W - 2 * P, 280, 44, C.acid);
  const qr = document.createElement('canvas');
  await QR.toCanvas(qr, url, { width: 228, margin: 0, color: { dark: C.ink, light: C.acid } });
  ctx.drawImage(qr, W - P - 26 - 228, boxY + 26);
  ctx.fillStyle = C.ink; ctx.font = '900 64px Figtree';
  ctx.fillText('Find your', P + 48, boxY + 104); ctx.fillText('Audio Twin', P + 48, boxY + 176);
  ctx.font = '700 34px Figtree'; ctx.fillText(new URL(url).host, P + 48, boxY + 236);

  ctx.fillStyle = C.dim; ctx.font = '600 26px Figtree';
  ctx.fillText('Fan-made. Not affiliated with Spotify.', P, H - 40);

  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
}

export function ShareCard({ me }: { me: MeResponse }) {
  const [url, setUrl] = useState<string | null>(null);
  const blob = useRef<Blob | null>(null);
  useEffect(() => {
    let u: string | null = null;
    drawCard(me).then((b) => { blob.current = b; u = URL.createObjectURL(b); setUrl(u); }).catch(() => {});
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [me]);

  async function share() {
    if (!blob.current) return;
    const file = new File([blob.current], 'my-audio-twin.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: SHARE_TEXT, url: siteUrl() + '/' }); return; }
    } catch { return; }
    const a = document.createElement('a'); a.href = url!; a.download = 'my-audio-twin.png'; a.click();
  }

  return (
    <section className="share-card" aria-labelledby="sc">
      <div className="share-copy">
        <h2 id="sc">Share your card</h2>
        <p className="note">A story-sized image with your top artist, top song and country, plus a link and QR code so friends can find their twins. It never includes your twin&rsquo;s details.</p>
        <div className="hero-actions" style={{ marginTop: 'var(--s-4)' }}>
          <button className="btn" onClick={share} disabled={!url}>Share image <ArrowRight /></button>
          {url && <a className="btn ghost" href={url} download="my-audio-twin.png">Download</a>}
        </div>
      </div>
      {url ? <img src={url} alt="Your shareable Audio Twin card" className="share-preview" /> : <div className="share-preview" aria-hidden />}
    </section>
  );
}

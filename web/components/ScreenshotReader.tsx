'use client';
import { useRef, useState } from 'react';
import { Check, Info } from './Icons';
import { detectKind, parseTopArtists, parseTopSongs, parseTwinCard, type TwinCardGuess } from '@/lib/ocr-parse';

// Reads Wrapped screenshots ON THE DEVICE with tesseract.js (prd.md §9: the image never
// leaves the browser; only the text the user confirms in the form is posted).

export interface ReadResult {
  twin?: TwinCardGuess;
  artists?: string[];
  songs?: string[];
}

type Status = { name: string; state: 'reading' | 'twin' | 'artists' | 'songs' | 'unknown' | 'error' };

async function imageSize(file: File): Promise<{ w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const r = { w: bmp.width, h: bmp.height };
  bmp.close();
  return r;
}

export function ScreenshotReader({ onRead }: { onRead: (r: ReadResult) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Status[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  async function read(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setProgress(0);
    const list = [...files].slice(0, 6);
    setItems(list.map((f) => ({ name: f.name, state: 'reading' })));
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: (m: { status: string; progress: number }) => { if (m.status === 'recognizing text') setProgress(m.progress); },
    });
    const result: ReadResult = {};
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      let state: Status['state'] = 'unknown';
      try {
        const full = await worker.recognize(f);
        const kind = detectKind(full.data.text);
        if (kind === 'twin') { result.twin = parseTwinCard(full.data.text); state = 'twin'; }
        else if (kind === 'artists') { result.artists = parseTopArtists(full.data.text); state = 'artists'; }
        else if (kind === 'songs') {
          // Second pass over only the text column, right of the album covers.
          const { w, h } = await imageSize(f);
          const left = Math.round(w * 0.38);
          const { data } = await worker.recognize(f, { rectangle: { left, top: 0, width: w - left, height: h } }, { blocks: true });
          const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text, confidence: l.confidence }))));
          result.songs = parseTopSongs(lines).map((s) => s.title);
          state = 'songs';
        }
      } catch { state = 'error'; }
      setItems((cur) => cur.map((it, j) => (j === i ? { ...it, state } : it)));
    }
    await worker.terminate();
    setBusy(false);
    if (input.current) input.current.value = '';
    onRead(result);
  }

  const label: Record<Status['state'], string> = {
    reading: 'Reading…', twin: 'Twin card', artists: 'Top artists', songs: 'Top songs',
    unknown: 'Couldn’t tell what this is', error: 'Couldn’t read this one',
  };

  return (
    <div className="reader">
      <div>
        <p className="label">Fill it in from screenshots</p>
        <p className="hint">Add your Audio Twin slide, plus your &ldquo;Your top artists&rdquo; and &ldquo;Your top songs&rdquo; slides if you like. We read them on your phone; the images are never uploaded. Check everything after.</p>
      </div>
      <label className={`btn ${busy ? 'ghost' : ''}`} aria-disabled={busy}>
        <input ref={input} type="file" accept="image/*" multiple className="visually-hidden" disabled={busy} onChange={(e) => read(e.target.files)} />
        {busy ? `Reading… ${Math.round(progress * 100)}%` : 'Choose screenshots'}
      </label>
      {items.length > 0 && (
        <ul className="reader-list" aria-live="polite">
          {items.map((it, i) => (
            <li key={i} className={it.state === 'unknown' || it.state === 'error' ? 'bad' : it.state === 'reading' ? '' : 'ok'}>
              {it.state === 'unknown' || it.state === 'error' ? <Info /> : it.state === 'reading' ? <span className="spin" aria-hidden /> : <Check />}
              {label[it.state]}
            </li>
          ))}
        </ul>
      )}
      <p className="note">Or just fill in the form below by hand.</p>
    </div>
  );
}

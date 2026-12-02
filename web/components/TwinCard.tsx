import { Blob, Note, Pin } from './Icons';
import { MONTHS, cap, countryName, listenLabel } from '@/lib/constants';

export interface CardData {
  city: string; country: string; age: number | string; sign: string; listenTime: string;
  joinYear: number | string; joinMonth: number | null; giftSong?: string; giftArtist?: string;
}

export function TwinCard({ who, data, tone = 'tangerine' }: { who: string; data: CardData; tone?: 'tangerine' | 'lilac' | 'pink' | 'acid' }) {
  const join = data.joinMonth ? `${MONTHS[data.joinMonth - 1]} ${data.joinYear}` : String(data.joinYear);
  return (
    <article className={`tcard ${tone}`}>
      <Blob className="blob" />
      <p className="who"><Pin /> {who}</p>
      <p className="city">{cap(data.city)}<br /><span style={{ fontSize: '0.55em', fontWeight: 700 }}>{countryName(data.country)}</span></p>
      <dl>
        <dt>Age</dt><dd>{data.age}</dd>
        <dt>Sign</dt><dd style={{ textTransform: 'capitalize' }}>{data.sign}</dd>
        <dt>Listens</dt><dd>{listenLabel(data.listenTime)}</dd>
        <dt>Joined</dt><dd>{join}</dd>
      </dl>
      {data.giftSong && (
        <div className="gift"><Note /><div><span>Gift song</span><b>{data.giftSong} · {data.giftArtist}</b></div></div>
      )}
    </article>
  );
}

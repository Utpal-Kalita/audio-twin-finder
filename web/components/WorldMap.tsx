'use client';
import { useEffect, useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath, geoCentroid } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { api } from '@/lib/api';
import { countryName } from '@/lib/constants';

// Aggregate-only map (prd.md §9): one dot per COUNTRY, sized by how many cards were posted from it.
// The API hides countries with fewer than 3 cards, so no dot ever points at one person.

const W = 960;
const H = 470;

// Small countries missing from the 1:110m outline: [lon, lat].
const FALLBACK: Record<string, [number, number]> = {
  SG: [103.8, 1.35], HK: [114.17, 22.3], MO: [113.55, 22.2], MT: [14.4, 35.9], BH: [50.55, 26.07], MV: [73.5, 4.2],
  MU: [57.55, -20.3], AD: [1.55, 42.5], MC: [7.42, 43.74], LI: [9.55, 47.15], SM: [12.45, 43.94], BB: [-59.55, 13.15],
  KN: [-62.75, 17.3], LC: [-60.97, 13.9], VC: [-61.2, 13.25], GD: [-61.68, 12.12], DM: [-61.35, 15.42], AG: [-61.8, 17.08],
  TO: [-175.2, -21.17], WS: [-172.1, -13.75], SC: [55.45, -4.62], KM: [43.35, -11.7], CV: [-23.6, 15.1], ST: [6.6, 0.25],
};

interface Spot { code: string; n: number; x: number; y: number }

export function WorldMap({ highlight }: { highlight?: string }) {
  const [land, setLand] = useState<Feature<Geometry, { name: string }>[] | null>(null);
  const [num2alpha, setNum2alpha] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<{ country: string; n: number }[] | null>(null);
  const [tip, setTip] = useState<Spot | null>(null);

  useEffect(() => {
    (async () => {
      const [{ feature }, topo, iso] = await Promise.all([
        import('topojson-client'),
        import('world-atlas/countries-110m.json'),
        import('i18n-iso-countries'),
      ]);
      const t = (topo as { default?: unknown }).default ?? topo;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fc = feature(t as any, (t as any).objects.countries) as unknown as FeatureCollection<Geometry, { name: string }>;
      setLand(fc.features.filter((f) => f.id !== '010')); // drop Antarctica
      const codes = iso.getAlpha2Codes ? Object.keys(iso.getAlpha2Codes()) : [];
      const m: Record<string, string> = {};
      for (const a2 of codes) { const nm = iso.alpha2ToNumeric(a2); if (nm) m[nm] = a2; }
      setNum2alpha(m);
    })().catch(() => setLand([]));
    api<{ countries: { country: string; n: number }[] }>('/api/map', { token: null })
      .then((r) => setCounts(r.countries)).catch(() => setCounts([]));
  }, []);

  const projection = useMemo(() => {
    const p = geoNaturalEarth1();
    if (land?.length) p.fitSize([W, H], { type: 'FeatureCollection', features: land });
    return p;
  }, [land]);
  const path = useMemo(() => geoPath(projection), [projection]);

  const spots: Spot[] = useMemo(() => {
    if (!land || !counts) return [];
    const byA2 = new Map<string, Feature<Geometry, { name: string }>>();
    for (const f of land) { const a2 = num2alpha[String(f.id)]; if (a2) byA2.set(a2, f); }
    return counts.flatMap(({ country, n }) => {
      const f = byA2.get(country);
      const ll = f ? geoCentroid(f) : FALLBACK[country];
      const xy = ll && projection(ll as [number, number]);
      return xy ? [{ code: country, n, x: xy[0], y: xy[1] }] : [];
    }).sort((a, b) => b.n - a.n);
  }, [land, counts, num2alpha, projection]);

  const total = counts?.reduce((s, c) => s + c.n, 0) ?? 0;
  const max = Math.max(1, ...spots.map((s) => s.n));
  const r = (n: number) => 5 + 13 * Math.sqrt(n / max);

  return (
    <figure className="map" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`World map of where cards were posted from: ${spots.length} countries`}>
        <g>{land?.map((f, i) => <path key={i} className="land" d={path(f) ?? ''} />)}</g>
        <g>
          {spots.map((s, i) => (
            <g key={s.code}
              tabIndex={0}
              role="button"
              aria-label={`${countryName(s.code)}: ${s.n} cards`}
              onMouseEnter={() => setTip(s)} onMouseLeave={() => setTip(null)}
              onFocus={() => setTip(s)} onBlur={() => setTip(null)}
              style={{ cursor: 'default', outline: 'none' }}>
              {i < 6 && <circle className="ring" cx={s.x} cy={s.y} r={r(s.n)} style={{ animationDelay: `${i * 0.4}s` }} />}
              <circle className={`dot ${s.code === highlight ? 'mine' : ''}`} cx={s.x} cy={s.y} r={r(s.n)} style={{ animationDelay: `${300 + i * 60}ms` }} />
            </g>
          ))}
        </g>
      </svg>
      {tip && (
        <span className="map-tip" style={{ left: `${(tip.x / W) * 100}%`, top: `${(tip.y / H) * 100}%` }}>
          {countryName(tip.code)} · {tip.n.toLocaleString()} {tip.n === 1 ? 'card' : 'cards'}
        </span>
      )}
      <figcaption className="map-legend">
        <span>{counts === null ? 'Loading the map…' : spots.length ? <><b>{total.toLocaleString()}</b> cards from <b>{spots.length}</b> {spots.length === 1 ? 'country' : 'countries'}</> : 'The first dots appear once 3 people from a country have posted.'}</span>
        <span>Countries only, never people. A country shows up at 3+ cards.</span>
      </figcaption>
      {spots.length > 0 && (
        <ol className="countries" aria-label="Countries with the most cards">
          {spots.slice(0, 8).map((s) => (
            <li key={s.code}>
              <span>{countryName(s.code)}</span>
              <span>{s.n.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}

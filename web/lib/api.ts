export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8787';
const KEY = 'atf_token';

export function getToken(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function setToken(t: string | null) {
  try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* private mode */ }
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = init.token === undefined ? getToken() : init.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(API + path, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  } catch {
    throw new ApiError('Can’t reach the server. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? 'Something went wrong.', res.status);
  return data as T;
}

export interface PersonOut { city: string; country: string; age: number; sign: string; listenTime: string; joinYear: number; joinMonth: number | null }
export interface MeResponse {
  status: 'pending_verify' | 'active' | 'paused' | 'matched';
  hasEmail: boolean;
  expiresAt: string;
  twin: PersonOut & { giftSong: string; giftArtist: string };
  self: PersonOut;
  taste: { artists: string[]; songs: string[] };
  explore: boolean;
  match: null | {
    state: 'candidate' | 'confirmed';
    kind: 'exact' | 'similar';
    percent: number;
    sharedArtists: number;
    sharedSongs: number;
    requestedByMe: boolean;
    giftFromTheirCard: { song: string; artist: string } | null;
    myGiftAnswer: number | null;
    waitingForThem: boolean;
    them?: PersonOut;
    myHandle?: string | null;
    theyDeclined?: boolean;
    theirHandle?: string | null;
  };
}

export interface SimilarItem {
  ref: string;
  percent: number;
  fields: { city: boolean; age: boolean; sign: boolean; listenTime: boolean; joined: boolean };
  sharedArtists: number;
  sharedSongs: number;
}

export interface ExploreItem { alias: string; country: string; artists: string[]; songs: string[]; percent: number; sharedArtists: number; sharedSongs: number }

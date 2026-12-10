// Live social counters — zero-CPU-first architecture:
//   1) Direct browser fetch for CORS-open APIs (0 Vercel server CPU)
//   2) Single bundled /api/social?platform=all fallback (15-min CDN cache)
//   3) Verified static fallback + 15-min localStorage cache

export interface SocialMediaStats {
  instagram?: number;
  tiktok?: number;
  twitter?: number;
  youtube?: number;
  whatsapp?: number;
}

export const FALLBACK = {
  instagram: 21300, // curated — Instagram walls all free readers for this account
  tiktok: 45800, // owner-confirmed TikTok followers (live sources down)
  twitter: 68568,
  youtube: 111326, // Level One Clan — live via Mixerno
  whatsapp: 36000, // no public API — curated
};

const CACHE_KEY = 'firas_social_cache_v2';
export const SOCIAL_TTL_MS = 15 * 60 * 1000;

async function fetchJson(url: string, timeoutMs = 7000): Promise<any> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.round(v);
  if (typeof v === 'string') {
    const n = parseInt(v.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

async function tryDirectTwitter(username = 'vfiras3'): Promise<number | null> {
  try {
    const d = await fetchJson(`https://api.fxtwitter.com/${username}`);
    return num(d?.user?.followers);
  } catch {
    return null;
  }
}

async function tryDirectYoutube(channelId = 'UCD7EpD4o6bw24c5o5vu4hGQ'): Promise<number | null> {
  try {
    const d = await fetchJson(`https://mixerno.space/api/youtube-channel-counter/user/${channelId}`);
    const entry = Array.isArray(d?.counts) ? d.counts.find((c: any) => c?.value === 'subscribers') : null;
    return num(entry?.count);
  } catch {
    return null;
  }
}

async function tryDirectTikTok(username = 'vfiras3'): Promise<number | null> {
  try {
    const d = await fetchJson(`https://user.tikmatrix.com/api/user?username=${username}`);
    return num(String(d?.stats?.Followers ?? '').replace(/,/g, ''));
  } catch {
    return null;
  }
}

export async function getInstagramFollowers(): Promise<number> {
  return FALLBACK.instagram;
}

export async function getTikTokFollowers(username = 'vfiras3'): Promise<number> {
  return (await tryDirectTikTok(username)) ?? FALLBACK.tiktok;
}

export async function getTwitterFollowers(username = 'vfiras3'): Promise<number> {
  return (await tryDirectTwitter(username)) ?? FALLBACK.twitter;
}

export async function getYouTubeSubscribers(channelId = 'UCD7EpD4o6bw24c5o5vu4hGQ'): Promise<number> {
  return (await tryDirectYoutube(channelId)) ?? FALLBACK.youtube;
}

export async function getWhatsAppSubscribers(): Promise<number> {
  return FALLBACK.whatsapp;
}

export async function getAllSocialMediaStats(): Promise<SocialMediaStats> {
  // 1) Try direct CORS-open fetches first (0 Vercel CPU)
  const [directTw, directYt, directTt] = await Promise.all([
    tryDirectTwitter('vfiras3'),
    tryDirectYoutube('UCD7EpD4o6bw24c5o5vu4hGQ'),
    tryDirectTikTok('vfiras3'),
  ]);

  let twitter = directTw;
  let youtube = directYt;
  let tiktok = directTt;

  // 2) Only if direct browser fetches failed (e.g. adblocker/CORS), do ONE bundled call to /api/social?platform=all
  if (!twitter || !youtube) {
    try {
      const server = await fetchJson('/api/social?platform=all');
      if (!twitter && typeof server?.twitter === 'number' && server.twitter > 0) twitter = server.twitter;
      if (!youtube && typeof server?.youtube === 'number' && server.youtube > 0) youtube = server.youtube;
      if (!tiktok && typeof server?.tiktok === 'number' && server.tiktok > 0) tiktok = server.tiktok;
    } catch { /* fallback below */ }
  }

  const stats: SocialMediaStats = {
    instagram: FALLBACK.instagram,
    tiktok: tiktok ?? FALLBACK.tiktok,
    twitter: twitter ?? FALLBACK.twitter,
    youtube: youtube ?? FALLBACK.youtube,
    whatsapp: FALLBACK.whatsapp,
  };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), stats }));
  } catch {}
  return stats;
}

/** Instant paint from cache (if fresh), so numbers show before any fetch runs. */
export function readSocialCache(): (SocialMediaStats & { _fresh: boolean }) | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { at, stats } = JSON.parse(raw);
    if (!stats) return null;
    return { ...stats, _fresh: Date.now() - at < SOCIAL_TTL_MS };
  } catch {
    return null;
  }
}

export function formatFollowerCount(count: number): string {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M+`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K+`;
  return count.toString();
}

export async function getCachedSocialMediaStats(): Promise<SocialMediaStats> {
  const cached = readSocialCache();
  if (cached?._fresh) return cached;
  return getAllSocialMediaStats();
}

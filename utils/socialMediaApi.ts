// Live social counters — real live counts with minimal Fluid Active CPU:
//   - Direct browser fetch for CORS-open APIs (Discord Invite, FixTweet, Mixerno YT)
//   - Single bundled /api/social?platform=all call (15-min Vercel Edge CDN cache) for Mixerno TikTok + fallbacks
//   - 15-min localStorage cache (firas_social_cache_v3)
//   - WhatsApp curated at 43K per owner instruction

export interface SocialMediaStats {
  instagram?: number;
  tiktok?: number;
  twitter?: number;
  youtube?: number;
  discord?: number;
  whatsapp?: number;
}

export const FALLBACK = {
  instagram: 21300,
  tiktok: 62327,
  twitter: 54738,
  youtube: 128932,
  discord: 19088,
  whatsapp: 43000,
};

const CACHE_KEY = 'firas_social_cache_v3';
export const SOCIAL_TTL_MS = 5 * 60 * 1000;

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

async function tryDirectDiscord(invite = 'tmfx'): Promise<number | null> {
  try {
    const d = await fetchJson(`https://discord.com/api/v10/invites/${invite}?with_counts=true`);
    return num(d?.approximate_member_count);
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

export async function getInstagramFollowers(): Promise<number> {
  return FALLBACK.instagram;
}

export async function getTikTokFollowers(): Promise<number> {
  try {
    const j = await fetchJson('/api/social?platform=tiktok');
    return num(j?.count) ?? FALLBACK.tiktok;
  } catch {
    return FALLBACK.tiktok;
  }
}

export async function getTwitterFollowers(username = 'vfiras3'): Promise<number> {
  return (await tryDirectTwitter(username)) ?? FALLBACK.twitter;
}

export async function getYouTubeSubscribers(channelId = 'UCD7EpD4o6bw24c5o5vu4hGQ'): Promise<number> {
  return (await tryDirectYoutube(channelId)) ?? FALLBACK.youtube;
}

export async function getDiscordMembers(invite = 'tmfx'): Promise<number> {
  return (await tryDirectDiscord(invite)) ?? FALLBACK.discord;
}

export async function getWhatsAppSubscribers(): Promise<number> {
  try {
    const j = await fetchJson('/api/social?platform=whatsapp');
    return num(j?.count) ?? FALLBACK.whatsapp;
  } catch {
    return FALLBACK.whatsapp;
  }
}

export async function getAllSocialMediaStats(): Promise<SocialMediaStats> {
  // Fetch CORS-open endpoints directly in browser (0 Vercel CPU) + 1 single cached /api/social?platform=all for TikTok & WhatsApp
  const [directTw, directDc, server] = await Promise.all([
    tryDirectTwitter('vfiras3'),
    tryDirectDiscord('tmfx'),
    fetchJson('/api/social?platform=all').catch(() => null),
  ]);

  const twitter = directTw ?? num(server?.twitter) ?? FALLBACK.twitter;
  const discord = directDc ?? num(server?.discord) ?? FALLBACK.discord;
  const tiktok = num(server?.tiktok) ?? FALLBACK.tiktok;
  const youtube = num(server?.youtube) ?? FALLBACK.youtube;
  const whatsapp = num(server?.whatsapp) ?? FALLBACK.whatsapp;

  const stats: SocialMediaStats = {
    instagram: FALLBACK.instagram,
    tiktok,
    twitter,
    youtube,
    discord,
    whatsapp,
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
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return count.toString();
}

export async function getCachedSocialMediaStats(): Promise<SocialMediaStats> {
  const cached = readSocialCache();
  if (cached?._fresh) return cached;
  return getAllSocialMediaStats();
}

// Vercel Edge Function — Live Social Counters API
// GET /api/social?platform=all|tiktok|instagram|youtube|twitter
// Optimizations:
//   - Supports ?platform=all (1 invocation instead of 4)
//   - Avoids heavy full-HTML Instagram scraping (which is login-walled)
//   - Long CDN cache (15m s-maxage + 1h SWR, and 5m cache on upstream errors)

export const config = {
  runtime: 'edge',
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const HANDLES = {
  tiktok: 'vfiras3',
  instagram: 'vfiras3',
  twitter: 'vfiras3',
  youtube: 'UCD7EpD4o6bw24c5o5vu4hGQ', // Level One Clan (Firas clan)
} as const;

type Platform = keyof typeof HANDLES;

async function fetchJson(url: string, timeoutMs = 6500): Promise<any> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: c.signal,
    });
    if (!r.ok) {
      await r.body?.cancel().catch(() => {});
      throw new Error(`HTTP ${r.status}`);
    }
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

function parseCompact(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input)) return Math.round(input);
  const s = String(input ?? '').replace(/,/g, '').trim();
  const m = s.match(/([\d.]+)\s*([KMB])?/i);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (!Number.isFinite(n)) return null;
  const u = (m[2] || '').toUpperCase();
  if (u === 'K') n *= 1e3;
  else if (u === 'M') n *= 1e6;
  else if (u === 'B') n *= 1e9;
  const out = Math.round(n);
  return out > 0 ? out : null;
}

async function getTikTok(): Promise<{ count: number; source: string } | null> {
  try {
    const d = await fetchJson(`https://user.tikmatrix.com/api/user?username=${HANDLES.tiktok}`);
    const n = parseCompact(d?.stats?.Followers);
    if (n) return { count: n, source: 'tikmatrix' };
  } catch {}
  try {
    const d = await fetchJson(`https://countik.com/api/tiktok/@${HANDLES.tiktok}`);
    const n = parseCompact(d?.followerCount ?? d?.followers ?? d?.follower_count);
    if (n) return { count: n, source: 'countik' };
  } catch {}
  return null;
}

async function getYouTube(): Promise<{ count: number; source: string } | null> {
  try {
    const d = await fetchJson(`https://mixerno.space/api/youtube-channel-counter/user/${HANDLES.youtube}`);
    const entry = Array.isArray(d?.counts) ? d.counts.find((c: any) => c?.value === 'subscribers') : null;
    const n = parseCompact(entry?.count);
    if (n) return { count: n, source: 'mixerno' };
  } catch {}
  try {
    const d = await fetchJson(`https://pipedapi.kavin.rocks/channel/${HANDLES.youtube}`);
    const n = parseCompact(d?.subscriberCount);
    if (n) return { count: n, source: 'piped' };
  } catch {}
  return null;
}

async function getTwitter(): Promise<{ count: number; source: string } | null> {
  try {
    const d = await fetchJson(`https://api.fxtwitter.com/${HANDLES.twitter}`);
    const n = parseCompact(d?.user?.followers);
    if (n) return { count: n, source: 'fxtwitter' };
  } catch {}
  try {
    const d = await fetchJson(
      `https://cdn.syndication.twimg.com/widgets/followbutton/info.json?screen_names=${HANDLES.twitter}`,
    );
    const n = parseCompact(Array.isArray(d) ? d[0]?.followers_count : d?.followers_count);
    if (n) return { count: n, source: 'syndication' };
  } catch {}
  return null;
}

async function getInstagram(): Promise<{ count: number; source: string } | null> {
  // Lightweight JSON endpoint only (no full-HTML page download/regex scraping)
  try {
    const d = await fetchJson(`https://i.instagram.com/api/v1/users/web_profile_info/?username=${HANDLES.instagram}`);
    const n = parseCompact(d?.data?.user?.edge_followed_by?.count);
    if (n) return { count: n, source: 'web_profile_info' };
  } catch {}
  return null;
}

export default async function handler(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawPlatform = (searchParams.get('platform') || '').toLowerCase();

  if (rawPlatform === 'all') {
    const [tiktok, youtube, twitter] = await Promise.all([getTikTok(), getYouTube(), getTwitter()]);
    return new Response(
      JSON.stringify({
        ok: true,
        tiktok: tiktok?.count ?? null,
        youtube: youtube?.count ?? null,
        twitter: twitter?.count ?? null,
        updatedAt: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=180, s-maxage=900, stale-while-revalidate=3600',
        },
      },
    );
  }

  const platform = rawPlatform as Platform;
  if (!platform || !(platform in HANDLES)) {
    return new Response(JSON.stringify({ error: 'Use ?platform=all|tiktok|instagram|youtube|twitter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60, s-maxage=300' },
    });
  }

  const loaders: Record<Platform, () => Promise<{ count: number; source: string } | null>> = {
    tiktok: getTikTok,
    instagram: getInstagram,
    youtube: getYouTube,
    twitter: getTwitter,
  };

  const res = await loaders[platform]();
  if (res) {
    return new Response(
      JSON.stringify({ platform, count: res.count, source: res.source, updatedAt: new Date().toISOString() }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=180, s-maxage=900, stale-while-revalidate=3600',
        },
      },
    );
  }

  return new Response(JSON.stringify({ platform, count: null, error: 'unavailable' }), {
    status: 502,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
    },
  });
}

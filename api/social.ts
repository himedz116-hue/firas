// Vercel Edge Function — Live Social Counters API
// GET /api/social?platform=all|tiktok|youtube|twitter|discord
// Uses verified live endpoints (Mixerno with Origin/Referer, FixTweet, Discord Invite)
// Long CDN cache (15m s-maxage + 1h SWR, and 5m cache on errors) to keep CPU near zero.

export const config = {
  runtime: 'edge',
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const HANDLES = {
  tiktok: 'vfiras3',
  twitter: 'vfiras3',
  youtube: 'UCD7EpD4o6bw24c5o5vu4hGQ',
  discord: 'tmfx',
  whatsapp: '0029VadcjLc4Y9lnhHoOAw0a',
} as const;

type Platform = keyof typeof HANDLES;

async function fetchJson(url: string, extraHeaders: Record<string, string> = {}, timeoutMs = 6500): Promise<any> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.9',
        ...extraHeaders,
      },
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

const MIXERNO_HEADERS = {
  Origin: 'https://mixerno.space',
  Referer: 'https://mixerno.space/',
};

async function getTikTok(): Promise<{ count: number; source: string } | null> {
  try {
    const d = await fetchJson(
      `https://mixerno.space/api/tiktok-user-counter/user/${HANDLES.tiktok}`,
      MIXERNO_HEADERS,
    );
    const entry = Array.isArray(d?.counts) ? d.counts.find((c: any) => c?.value === 'followers') : null;
    const n = parseCompact(entry?.count);
    if (n) return { count: n, source: 'mixerno_tiktok' };
  } catch {}
  return null;
}

async function getYouTube(): Promise<{ count: number; source: string } | null> {
  try {
    const d = await fetchJson(
      `https://mixerno.space/api/youtube-channel-counter/user/${HANDLES.youtube}`,
      MIXERNO_HEADERS,
    );
    const entry = Array.isArray(d?.counts) ? d.counts.find((c: any) => c?.value === 'subscribers') : null;
    const n = parseCompact(entry?.count);
    if (n) return { count: n, source: 'mixerno_yt' };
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
      `https://mixerno.space/api/twitter-user-counter/user/${HANDLES.twitter}`,
      MIXERNO_HEADERS,
    );
    const entry = Array.isArray(d?.counts) ? d.counts.find((c: any) => c?.value === 'followers') : null;
    const n = parseCompact(entry?.count);
    if (n) return { count: n, source: 'mixerno_twitter' };
  } catch {}
  return null;
}

async function getDiscord(): Promise<{ count: number; source: string } | null> {
  try {
    const d = await fetchJson(`https://discord.com/api/v10/invites/${HANDLES.discord}?with_counts=true`);
    const n = parseCompact(d?.approximate_member_count);
    if (n) return { count: n, source: 'discord_invite' };
  } catch {}
  return null;
}

async function getWhatsApp(): Promise<{ count: number; source: string } | null> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6500);
  try {
    const r = await fetch(`https://whatsapp.com/channel/${HANDLES.whatsapp}`, {
      headers: { Accept: 'text/html', 'User-Agent': 'facebookexternalhit/1.1' },
      signal: c.signal,
    });
    if (!r.ok || !r.body) return null;
    // Read only the <head> chunks (~16KB) and stop early so we never scan 185KB of body HTML
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let head = '';
    while (head.length < 24576) {
      const { value, done } = await reader.read();
      if (done) break;
      head += dec.decode(value, { stream: true });
      if (head.includes('</head>') || head.includes('og:description')) break;
    }
    await reader.cancel().catch(() => {});
    const m =
      head.match(/property="og:description"\s+content="[^"]*?([\d.,]+\s*[KMB]?)\s+followers/i) ||
      head.match(/Join\s+([\d.,]+\s*[KMB]?)\s+followers/i);
    const n = m ? parseCompact(m[1]) : null;
    if (n) return { count: n, source: 'whatsapp_og' };
  } catch {} finally {
    clearTimeout(t);
  }
  return null;
}

export default async function handler(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawPlatform = (searchParams.get('platform') || '').toLowerCase();

  if (rawPlatform === 'all') {
    const [tiktok, youtube, twitter, discord, whatsapp] = await Promise.all([
      getTikTok(),
      getYouTube(),
      getTwitter(),
      getDiscord(),
      getWhatsApp(),
    ]);
    return new Response(
      JSON.stringify({
        ok: true,
        tiktok: tiktok?.count ?? null,
        youtube: youtube?.count ?? null,
        twitter: twitter?.count ?? null,
        discord: discord?.count ?? null,
        whatsapp: whatsapp?.count ?? null,
        updatedAt: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=180, s-maxage=600, stale-while-revalidate=1800',
        },
      },
    );
  }

  const platform = rawPlatform as Platform;
  if (!platform || !(platform in HANDLES)) {
    return new Response(JSON.stringify({ error: 'Use ?platform=all|tiktok|youtube|twitter|discord|whatsapp' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60, s-maxage=300' },
    });
  }

  const loaders: Record<Platform, () => Promise<{ count: number; source: string } | null>> = {
    tiktok: getTikTok,
    youtube: getYouTube,
    twitter: getTwitter,
    discord: getDiscord,
    whatsapp: getWhatsApp,
  };

  const res = await loaders[platform]();
  if (res) {
    return new Response(
      JSON.stringify({ platform, count: res.count, source: res.source, updatedAt: new Date().toISOString() }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=120, s-maxage=300, stale-while-revalidate=1800',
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

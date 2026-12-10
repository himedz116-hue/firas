// Vercel Edge Function — Smart Cached Kick/Community Proxy + Batched Bundles
// Reduces Fluid Active CPU by:
//   1) Streaming pass-through responses (no unnecessary JSON.parse/stringify)
//   2) Caching BOTH successes and upstream errors on Vercel Edge CDN
//   3) Providing batched endpoints (?bundle=hub | ?bundle=botrix) to turn 20+ calls into 1
//   4) Using web.kick.com/api/v1 for real working VOD UUIDs & Clips + fallback to v2

export const config = {
  runtime: 'edge',
};

const ALLOWED_HOSTS = new Set([
  'kick.com',
  'www.kick.com',
  'web.kick.com',
  'botrix.live',
  'api.fxtwitter.com',
  'streamlabs.com',
]);

const UPSTREAM_HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

const CHANNEL_SLUG = 'firas';
const CHANNEL_ID_FALLBACK = 5976349;

async function fetchWithTimeout(url: string, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers: UPSTREAM_HEADERS, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonSafe(url: string, timeoutMs = 8000): Promise<any | null> {
  try {
    const res = await fetchWithTimeout(url, timeoutMs);
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

function cacheHeaderFor(targetUrl: string): string {
  if (targetUrl.includes('api.fxtwitter.com')) {
    return 'public, max-age=120, s-maxage=1800, stale-while-revalidate=3600';
  }
  if (targetUrl.includes('botrix.live')) {
    return 'public, max-age=60, s-maxage=300, stale-while-revalidate=900';
  }
  if (targetUrl.includes('/videos') || targetUrl.includes('/clips') || targetUrl.includes('/leaderboards')) {
    return 'public, max-age=60, s-maxage=300, stale-while-revalidate=900';
  }
  if (targetUrl.includes('/api/v2/channels/') && !targetUrl.endsWith(`/${CHANNEL_SLUG}`)) {
    return 'public, max-age=120, s-maxage=1800, stale-while-revalidate=3600';
  }
  return 'public, max-age=30, s-maxage=90, stale-while-revalidate=300';
}

function jsonResponse(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cacheControl,
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function handleHubBundle(): Promise<Response> {
  // Fetch v2 channel + leaderboards first (and web.kick v1 videos/clips using known channel id in parallel!)
  const [channel, leaderboards, v1Videos, v1Clips] = await Promise.all([
    fetchJsonSafe(`https://kick.com/api/v2/channels/${CHANNEL_SLUG}`),
    fetchJsonSafe(`https://kick.com/api/v2/channels/${CHANNEL_SLUG}/leaderboards`),
    fetchJsonSafe(`https://web.kick.com/api/v1/channels/${CHANNEL_ID_FALLBACK}/videos`),
    fetchJsonSafe(`https://web.kick.com/api/v1/channels/${CHANNEL_ID_FALLBACK}/clips`),
  ]);

  let videos = Array.isArray(v1Videos?.data) ? v1Videos.data : null;
  if (!videos) {
    const v2Videos = await fetchJsonSafe(`https://kick.com/api/v2/channels/${CHANNEL_SLUG}/videos`);
    videos = Array.isArray(v2Videos) ? v2Videos : Array.isArray(v2Videos?.videos) ? v2Videos.videos : null;
  }

  let clips = Array.isArray(v1Clips?.data?.clips) ? v1Clips.data.clips : null;
  if (!clips) {
    const v2Clips = await fetchJsonSafe(`https://kick.com/api/v2/channels/${CHANNEL_SLUG}/clips`);
    clips = Array.isArray(v2Clips?.clips) ? v2Clips.clips : Array.isArray(v2Clips) ? v2Clips : null;
  }

  if (!channel && !leaderboards && !videos && !clips) {
    return jsonResponse(
      { ok: false, error: 'upstream_unavailable' },
      502,
      'public, max-age=15, s-maxage=45, stale-while-revalidate=120',
    );
  }

  return jsonResponse(
    { ok: true, channel, leaderboards, videos, clips, updatedAt: new Date().toISOString() },
    200,
    'public, max-age=45, s-maxage=120, stale-while-revalidate=600',
  );
}

async function handleBotrixBundle(): Promise<Response> {
  const raw = await fetchJsonSafe(
    `https://botrix.live/api/public/leaderboard?platform=kick&user=${CHANNEL_SLUG}`,
    10000,
  );
  if (!Array.isArray(raw)) {
    return jsonResponse(
      { ok: false, entries: [], profiles: {} },
      502,
      'public, max-age=30, s-maxage=60, stale-while-revalidate=180',
    );
  }

  const sorted = [...raw]
    .sort(
      (a: any, b: any) =>
        (Number.isFinite(b?.watchtime) ? Math.max(0, b.watchtime) : 0) -
          (Number.isFinite(a?.watchtime) ? Math.max(0, a.watchtime) : 0) ||
        String(a?.name || '').localeCompare(String(b?.name || ''), undefined, { sensitivity: 'base' }),
    )
    .slice(0, 50);

  const topNames: string[] = sorted
    .slice(0, 15)
    .map((e: any) => String(e?.name || '').trim())
    .filter(Boolean);

  const profiles: Record<string, { avatar: string; followers: number | null; bio: string; verified: boolean }> = {};
  await Promise.all(
    topNames.map(async (name) => {
      const json = await fetchJsonSafe(
        `https://kick.com/api/v2/channels/${encodeURIComponent(name)}`,
        6500,
      );
      const d = json?.data || json;
      if (!d) return;
      const followers =
        d?.followers_count != null
          ? parseInt(String(d.followers_count).replace(/[^\d]/g, ''), 10) || null
          : null;
      profiles[name] = {
        avatar: d?.user?.profile_pic || '',
        followers,
        bio: d?.user?.bio || '',
        verified: d?.verified === true,
      };
    }),
  );

  return jsonResponse(
    { ok: true, entries: sorted, profiles, updatedAt: new Date().toISOString() },
    200,
    'public, max-age=120, s-maxage=600, stale-while-revalidate=1800',
  );
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  const { searchParams } = new URL(request.url);
  const bundle = searchParams.get('bundle');
  if (bundle === 'hub') return handleHubBundle();
  if (bundle === 'botrix') return handleBotrixBundle();

  const endpoint = searchParams.get('endpoint');
  if (!endpoint) {
    return jsonResponse({ error: 'Endpoint is required' }, 400, 'public, max-age=60, s-maxage=300');
  }

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return jsonResponse({ error: 'Invalid endpoint URL' }, 400, 'public, max-age=60, s-maxage=300');
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    return jsonResponse({ error: 'Endpoint host not allowed' }, 403, 'public, max-age=60, s-maxage=3600');
  }

  try {
    const apiResponse = await fetchWithTimeout(parsed.toString(), 9500);

    if (!apiResponse.ok) {
      await apiResponse.body?.cancel().catch(() => {});
      return jsonResponse(
        { error: `Upstream HTTP ${apiResponse.status}` },
        apiResponse.status,
        'public, max-age=15, s-maxage=45, stale-while-revalidate=120',
      );
    }

    return new Response(apiResponse.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': cacheHeaderFor(parsed.toString()),
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error: any) {
    return jsonResponse(
      { error: `Upstream error: ${error?.message || 'failed'}` },
      502,
      'public, max-age=15, s-maxage=45, stale-while-revalidate=120',
    );
  }
}

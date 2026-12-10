// Client-side Kick & Community API layer
// - In-flight Promise deduplication (prevents duplicate calls across App + StatsSection)
// - localStorage TTL caching (prevents hammering Vercel on reloads/navigation)
// - Batched bundles (/api/kick?bundle=hub and ?bundle=botrix)

const IN_FLIGHT = new Map<string, Promise<any>>();
const MEM_CACHE = new Map<string, { at: number; data: any }>();
const LS_PREFIX = 'firas_kick_cache_v2_';

function readLocal(key: string, ttlMs: number): any | null {
  const mem = MEM_CACHE.get(key);
  if (mem && Date.now() - mem.at < ttlMs) return mem.data;
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.at !== 'number') return null;
    if (Date.now() - parsed.at < ttlMs) {
      MEM_CACHE.set(key, parsed);
      return parsed.data;
    }
  } catch { /* ignore */ }
  return null;
}

function readStaleLocal(key: string): any | null {
  const mem = MEM_CACHE.get(key);
  if (mem) return mem.data;
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.data ?? null;
  } catch {
    return null;
  }
}

function writeLocal(key: string, data: any): void {
  const entry = { at: Date.now(), data };
  MEM_CACHE.set(key, entry);
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(entry));
  } catch { /* quota exceeded or private mode */ }
}

async function fetchProxyJson(url: string, timeoutMs = 13000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function kickFetch(endpoint: string, forceFresh = false, ttlMs = 120_000): Promise<any> {
  const cacheKey = `ep_${endpoint}`;
  if (!forceFresh) {
    const cached = readLocal(cacheKey, ttlMs);
    if (cached !== null) return cached;
  }

  const existing = IN_FLIGHT.get(cacheKey);
  if (existing) return existing;

  const proxyUrl = `/api/kick?endpoint=${encodeURIComponent(endpoint)}`;
  const task = (async () => {
    try {
      const data = await fetchProxyJson(proxyUrl);
      if (data && !data.error) {
        writeLocal(cacheKey, data);
        return data;
      }
      return readStaleLocal(cacheKey);
    } catch {
      return readStaleLocal(cacheKey);
    } finally {
      IN_FLIGHT.delete(cacheKey);
    }
  })();

  IN_FLIGHT.set(cacheKey, task);
  return task;
}

export interface KickHubBundle {
  channel: any | null;
  leaderboards: any | null;
  videos: any | null;
}

/**
 * Fetches channel live info, gift leaderboards, and past VODs in ONE server invocation.
 * Shared across App.tsx and StatsSection.tsx via in-flight deduplication + 90s cache.
 */
export async function fetchKickHub(forceFresh = false, ttlMs = 90_000): Promise<KickHubBundle | null> {
  const cacheKey = 'bundle_hub';
  if (!forceFresh) {
    const cached = readLocal(cacheKey, ttlMs);
    if (cached) return cached;
  }

  const existing = IN_FLIGHT.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res = await fetchProxyJson('/api/kick?bundle=hub');
      if (res?.ok && (res.channel || res.leaderboards || res.videos)) {
        const bundle: KickHubBundle = {
          channel: res.channel ?? null,
          leaderboards: res.leaderboards ?? null,
          videos: res.videos ?? null,
        };
        writeLocal(cacheKey, bundle);
        return bundle;
      }
      return readStaleLocal(cacheKey);
    } catch {
      return readStaleLocal(cacheKey);
    } finally {
      IN_FLIGHT.delete(cacheKey);
    }
  })();

  IN_FLIGHT.set(cacheKey, task);
  return task;
}

export interface BotrixBundle {
  entries: any[];
  profiles: Record<string, { avatar: string; followers: number | null; bio: string; verified: boolean }>;
}

/**
 * Fetches Botrix leaderboard + top 15 Kick chatter profiles in ONE server invocation.
 * Cached for 10 minutes on both client (localStorage) and Vercel Edge CDN.
 */
export async function fetchBotrixBundle(ttlMs = 10 * 60 * 1000): Promise<BotrixBundle | null> {
  const cacheKey = 'bundle_botrix';
  const cached = readLocal(cacheKey, ttlMs);
  if (cached) return cached;

  const existing = IN_FLIGHT.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res = await fetchProxyJson('/api/kick?bundle=botrix', 14000);
      if (res?.ok && Array.isArray(res.entries)) {
        const bundle: BotrixBundle = {
          entries: res.entries,
          profiles: res.profiles || {},
        };
        writeLocal(cacheKey, bundle);
        return bundle;
      }
      return readStaleLocal(cacheKey);
    } catch {
      return readStaleLocal(cacheKey);
    } finally {
      IN_FLIGHT.delete(cacheKey);
    }
  })();

  IN_FLIGHT.set(cacheKey, task);
  return task;
}

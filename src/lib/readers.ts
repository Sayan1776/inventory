import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { fetchAniListExternalLinks, type AniListExternalLink } from "@/lib/anilist";
import { getMangaReadUrl, getWeekdayId, sanitizeExternalUrl, type ContentType, type Weekday } from "@/types/library";

export type ReadSourceKind =
  | "custom"
  | "mangadex_chapter"
  | "mangadex_series"
  | "official"
  | "mangadot_search";

export interface ResolvedReadTarget {
  url: string;
  source: ReadSourceKind;
  label: string;
  badge: string;
}

export interface ResolvedReadResult {
  primary: ResolvedReadTarget;
  alternatives: ResolvedReadTarget[];
}

export interface ResolveReadInput {
  title: string;
  altTitle?: string;
  contentType: ContentType;
  anilistId?: number;
  targetChapter?: number;
  readUrl?: string;
}

const MANGADEX_API = "https://api.mangadex.org";
const MANGADEX_PROXY = "/mangadex-api";
const CACHE_STORAGE_KEY = "anivault.readerCache.v1";
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const OFFICIAL_READER_SITES = new Set([
  "MANGA Plus",
  "MANGA Plus by SHUEISHA",
  "WEBTOON",
  "Webtoons",
  "VIZ",
  "Viz",
  "Shonen Jump",
  "Tapas",
  "Tappytoon",
  "Lezhin",
  "Lezhin Comics",
  "Comikey",
  "Crunchyroll",
  "Azuki",
  "MangaDex",
  "KMANGA",
  "K MANGA",
  "BOOK☆WALKER",
  "BookWalker",
  "INKR",
  "Pocket Comics",
  "Manta",
]);

const memCache = new Map<string, { expiresAt: number; result: ResolvedReadResult }>();

function loadCacheMap(): Record<string, { expiresAt: number; result: ResolvedReadResult }> {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, { expiresAt: number; result: ResolvedReadResult }>;
  } catch {
    return {};
  }
}

function getCachedResolution(key: string): ResolvedReadResult | null {
  const now = Date.now();
  const memHit = memCache.get(key);
  if (memHit && memHit.expiresAt > now) {
    return memHit.result;
  }
  const disk = loadCacheMap()[key];
  if (disk && disk.expiresAt > now) {
    memCache.set(key, disk);
    return disk.result;
  }
  return null;
}

function setCachedResolution(key: string, result: ResolvedReadResult): void {
  const entry = { expiresAt: Date.now() + CACHE_TTL_MS, result };
  memCache.set(key, entry);
  try {
    const disk = loadCacheMap();
    const now = Date.now();
    const pruned: Record<string, { expiresAt: number; result: ResolvedReadResult }> = {};
    for (const [k, v] of Object.entries(disk)) {
      if (v && v.expiresAt > now) pruned[k] = v;
    }
    pruned[key] = entry;
    const keys = Object.keys(pruned);
    if (keys.length > 80) {
      for (const oldKey of keys.slice(0, keys.length - 80)) {
        delete pruned[oldKey];
      }
    }
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore quota errors
  }
}

function normalizeTitleText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

function titleSimilarity(a: string, b: string): number {
  const na = normalizeTitleText(a);
  const nb = normalizeTitleText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 100;
  if (na.startsWith(nb) || nb.startsWith(na)) {
    const minLen = Math.min(na.length, nb.length);
    const maxLen = Math.max(na.length, nb.length);
    if (minLen / maxLen >= 0.72) return 85;
  }
  const tokensA = new Set(na.split(" ").filter(Boolean));
  const tokensB = new Set(nb.split(" ").filter(Boolean));
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union > 0 ? Math.round((overlap / union) * 75) : 0;
}

interface MangaDexManga {
  id: string;
  attributes?: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    originalLanguage?: string;
    availableTranslatedLanguages?: string[];
    links?: Record<string, string>;
  };
}

interface MangaDexRelationship {
  id: string;
  type: string;
  attributes?: MangaDexManga["attributes"] & {
    fileName?: string;
  };
}

interface MangaDexChapter {
  id: string;
  attributes?: {
    chapter?: string | null;
    title?: string | null;
    pages?: number;
    externalUrl?: string | null;
    translatedLanguage?: string;
    readableAt?: string;
  };
  relationships?: MangaDexRelationship[];
}

export interface ChapterDropItem {
  chapterId: string;
  mangaId: string;
  title: string;
  contentType: "manga" | "manhwa";
  chapterLabel: string;
  publishedAtUnix: number;
  weekdayId: Weekday;
  url: string;
  coverImage?: string;
  anilistId?: number;
}

async function fetchMangaDexJson<T>(pathAndQuery: string, timeoutMs = 6000): Promise<T | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await CapacitorHttp.get({
        url: `${MANGADEX_API}${pathAndQuery}`,
        headers: {
          Accept: "application/json",
          "User-Agent": "AniVault/2.0 (android-app)",
        },
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      if (res.status < 200 || res.status >= 300 || !res.data) return null;
      return (typeof res.data === "string" ? JSON.parse(res.data) : res.data) as T;
    } catch {
      return null;
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${MANGADEX_PROXY}${pathAndQuery}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function findBestMangaDexManga(
  title: string,
  altTitle: string | undefined,
  contentType: ContentType
): Promise<MangaDexManga | null> {
  const queries = [title.trim()];
  if (altTitle && altTitle.trim() && altTitle.trim().toLowerCase() !== title.trim().toLowerCase()) {
    queries.push(altTitle.trim());
  }

  let bestManga: MangaDexManga | null = null;
  let bestScore = 0;

  for (const q of queries) {
    if (!q) continue;
    const searchPath =
      `/manga?title=${encodeURIComponent(q)}` +
      "&limit=8&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica" +
      "&order[followedCount]=desc";
    const data = await fetchMangaDexJson<{ data?: MangaDexManga[] }>(searchPath);
    const list = data?.data ?? [];

    for (const item of list) {
      const candidateTitles: string[] = [];
      if (item.attributes?.title) {
        candidateTitles.push(...Object.values(item.attributes.title));
      }
      for (const altObj of item.attributes?.altTitles ?? []) {
        candidateTitles.push(...Object.values(altObj));
      }

      let score = 0;
      for (const cand of candidateTitles) {
        score = Math.max(score, titleSimilarity(title, cand));
        if (altTitle) score = Math.max(score, titleSimilarity(altTitle, cand));
      }

      if (score < 42) continue;

      const origLang = item.attributes?.originalLanguage;
      if (contentType === "manhwa" && origLang === "ko") score += 8;
      if (contentType === "manga" && origLang === "ja") score += 6;
      if (item.attributes?.availableTranslatedLanguages?.includes("en")) score += 5;

      if (score > bestScore) {
        bestScore = score;
        bestManga = item;
      }
    }

    if (bestScore >= 95) break;
  }

  return bestManga;
}

async function resolveOnMangaDex(
  title: string,
  altTitle: string | undefined,
  contentType: ContentType,
  targetChapter: number
): Promise<{ chapterTarget: ResolvedReadTarget | null; seriesTarget: ResolvedReadTarget | null }> {
  const bestManga = await findBestMangaDexManga(title, altTitle, contentType);
  if (!bestManga) {
    return { chapterTarget: null, seriesTarget: null };
  }

  const mangaId = bestManga.id;
  const chNum = Math.max(1, Math.floor(targetChapter || 1));

  // Try fetching the exact English chapter first
  const chFeedPath =
    `/manga/${mangaId}/feed?translatedLanguage[]=en` +
    `&chapter=${encodeURIComponent(String(chNum))}` +
    "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica" +
    "&limit=5&order[readableAt]=desc";
  const chData = await fetchMangaDexJson<{ data?: MangaDexChapter[] }>(chFeedPath);
  const chapters = chData?.data ?? [];

  const readableChapter =
    chapters.find((c) => (c.attributes?.pages ?? 0) > 0) ||
    chapters.find((c) => Boolean(sanitizeExternalUrl(c.attributes?.externalUrl)));

  let chapterTarget: ResolvedReadTarget | null = null;
  if (readableChapter) {
    const ext = sanitizeExternalUrl(readableChapter.attributes?.externalUrl);
    const url =
      (readableChapter.attributes?.pages ?? 0) > 0
        ? `https://mangadex.org/chapter/${readableChapter.id}`
        : (ext as string);
    chapterTarget = {
      url,
      source: "mangadex_chapter",
      label: `Read Ch. ${chNum} on MangaDex`,
      badge: `Ch. ${chNum} · MangaDex`,
    };
  }

  // Verify at least one English chapter or external release exists on MangaDex
  let hasEnglish = Boolean(chapterTarget);
  if (!hasEnglish) {
    const anyFeedPath =
      `/manga/${mangaId}/feed?translatedLanguage[]=en` +
      "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&limit=1";
    const anyData = await fetchMangaDexJson<{ data?: MangaDexChapter[] }>(anyFeedPath);
    hasEnglish = (anyData?.data?.length ?? 0) > 0;
  }

  const seriesTarget: ResolvedReadTarget | null = hasEnglish
    ? {
        url: `https://mangadex.org/title/${mangaId}`,
        source: "mangadex_series",
        label: "Open series on MangaDex",
        badge: "MangaDex",
      }
    : null;

  return { chapterTarget, seriesTarget };
}

function rankAniListOfficialLinks(links: AniListExternalLink[]): ResolvedReadTarget[] {
  const scored: Array<{ target: ResolvedReadTarget; weight: number }> = [];
  const seenUrls = new Set<string>();

  for (const link of links) {
    const clean = sanitizeExternalUrl(link.url);
    if (!clean || seenUrls.has(clean)) continue;
    const isKnownReader = OFFICIAL_READER_SITES.has(link.site);
    const isStreaming = link.type === "STREAMING";
    if (!isKnownReader && !isStreaming) continue;

    seenUrls.add(clean);
    let weight = 0;
    if (isKnownReader) weight += 50;
    if (isStreaming) weight += 30;
    if (!link.language || /^en/i.test(link.language)) weight += 25;

    scored.push({
      weight,
      target: {
        url: clean,
        source: "official",
        label: `Read on ${link.site}`,
        badge: link.site,
      },
    });
  }

  return scored.sort((a, b) => b.weight - a.weight).map((s) => s.target);
}

export function getImmediateReadTarget(opts: {
  title: string;
  readUrl?: string;
}): ResolvedReadTarget {
  const custom = sanitizeExternalUrl(opts.readUrl);
  if (custom) {
    let host = "Saved link";
    try {
      host = new URL(custom).hostname.replace(/^www\./, "");
    } catch {
      // ignore
    }
    return {
      url: custom,
      source: "custom",
      label: "Open saved reading link",
      badge: host,
    };
  }
  return {
    url: getMangaReadUrl(opts.title),
    source: "mangadot_search",
    label: "Search on MangaDot",
    badge: "MangaDot Search",
  };
}

export async function resolveMangaReadTarget(input: ResolveReadInput): Promise<ResolvedReadResult> {
  const fallback = getImmediateReadTarget({ title: input.title, readUrl: input.readUrl });
  if (fallback.source === "custom") {
    return {
      primary: fallback,
      alternatives: [
        {
          url: getMangaReadUrl(input.title),
          source: "mangadot_search",
          label: "Search on MangaDot",
          badge: "MangaDot Search",
        },
      ],
    };
  }

  const chapterKey = Math.max(1, Math.floor(input.targetChapter || 1));
  const cacheKey = `${input.anilistId ?? input.title.trim().toLowerCase()}::${input.contentType}::${chapterKey}`;
  const cached = getCachedResolution(cacheKey);
  if (cached) return cached;

  const [dexResult, aniLinks] = await Promise.all([
    resolveOnMangaDex(input.title, input.altTitle, input.contentType, chapterKey),
    input.anilistId ? fetchAniListExternalLinks(input.anilistId) : Promise.resolve([]),
  ]);

  const officialTargets = rankAniListOfficialLinks(aniLinks);
  const candidates: ResolvedReadTarget[] = [];

  if (dexResult.chapterTarget) candidates.push(dexResult.chapterTarget);
  for (const off of officialTargets) {
    // Avoid duplicating MangaDex if AniList also links to MangaDex and we already resolved it
    if (
      (dexResult.chapterTarget || dexResult.seriesTarget) &&
      off.url.includes("mangadex.org")
    ) {
      continue;
    }
    candidates.push(off);
  }
  if (dexResult.seriesTarget && !dexResult.chapterTarget) {
    candidates.push(dexResult.seriesTarget);
  } else if (dexResult.seriesTarget && dexResult.chapterTarget) {
    candidates.push(dexResult.seriesTarget);
  }
  candidates.push(fallback);

  const unique: ResolvedReadTarget[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (!seen.has(c.url)) {
      seen.add(c.url);
      unique.push(c);
    }
  }

  const result: ResolvedReadResult = {
    primary: unique[0] || fallback,
    alternatives: unique.slice(1, 4),
  };

  setCachedResolution(cacheKey, result);
  return result;
}

const LIVE_DROPS_TTL_MS = 5 * 60 * 1000;
let liveDropsCache: { expiresAt: number; items: ChapterDropItem[] } | null = null;

function pickMangaDexTitle(attrs?: MangaDexManga["attributes"]): string {
  const titles = attrs?.title;
  if (!titles) return "Untitled";
  if (titles.en) return titles.en;
  if (titles["ja-ro"]) return titles["ja-ro"];
  if (titles["ko-ro"]) return titles["ko-ro"];
  for (const alt of attrs?.altTitles ?? []) {
    if (alt.en) return alt.en;
  }
  return Object.values(titles)[0] || "Untitled";
}

export async function fetchLiveChapterDrops(forceRefresh = false): Promise<ChapterDropItem[]> {
  const now = Date.now();
  if (!forceRefresh && liveDropsCache && liveDropsCache.expiresAt > now) {
    return liveDropsCache.items;
  }

  const path =
    "/chapter?translatedLanguage[]=en" +
    "&order[readableAt]=desc" +
    "&contentRating[]=safe&contentRating[]=suggestive" +
    "&includes[]=manga&limit=50";

  const data = await fetchMangaDexJson<{ data?: MangaDexChapter[] }>(path, 7000);
  const rawList = data?.data ?? [];

  const seenManga = new Set<string>();
  const items: ChapterDropItem[] = [];

  for (const ch of rawList) {
    const extUrl = sanitizeExternalUrl(ch.attributes?.externalUrl);
    const hasPages = (ch.attributes?.pages ?? 0) > 0;
    if (!hasPages && !extUrl) continue;

    const mangaRel = ch.relationships?.find((r) => r.type === "manga");
    if (!mangaRel || seenManga.has(mangaRel.id)) continue;
    seenManga.add(mangaRel.id);

    const readableIso = ch.attributes?.readableAt;
    const parsedMs = readableIso ? Date.parse(readableIso) : Date.now();
    const publishedMs = Number.isNaN(parsedMs) ? Date.now() : parsedMs;
    const publishedAtUnix = Math.floor(publishedMs / 1000);

    const origLang = mangaRel.attributes?.originalLanguage;
    const contentType: "manga" | "manhwa" = origLang === "ko" ? "manhwa" : "manga";
    const chNum = ch.attributes?.chapter?.trim();
    const chapterLabel = chNum ? `Ch. ${chNum}` : "New chapter";

    const alRaw = mangaRel.attributes?.links?.al;
    const alParsed = alRaw ? Number.parseInt(alRaw, 10) : NaN;

    items.push({
      chapterId: ch.id,
      mangaId: mangaRel.id,
      title: pickMangaDexTitle(mangaRel.attributes),
      contentType,
      chapterLabel,
      publishedAtUnix,
      weekdayId: getWeekdayId(new Date(publishedMs)),
      url: hasPages ? `https://mangadex.org/chapter/${ch.id}` : (extUrl as string),
      anilistId: Number.isFinite(alParsed) ? alParsed : undefined,
    });

    if (items.length >= 16) break;
  }

  if (items.length > 0) {
    const idsQuery = items.map((i) => `ids[]=${encodeURIComponent(i.mangaId)}`).join("&");
    const coverRes = await fetchMangaDexJson<{
      data?: Array<{ id: string; relationships?: MangaDexRelationship[] }>;
    }>(`/manga?${idsQuery}&includes[]=cover_art&limit=20`);

    if (coverRes?.data) {
      const fileByManga = new Map<string, string>();
      for (const m of coverRes.data) {
        const cov = m.relationships?.find((r) => r.type === "cover_art");
        const fn = cov?.attributes?.fileName;
        if (fn) fileByManga.set(m.id, fn);
      }

      const useProxyCover =
        !Capacitor.isNativePlatform() &&
        (import.meta.env.DEV ||
          (typeof window !== "undefined" &&
            (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")));

      for (const item of items) {
        const fn = fileByManga.get(item.mangaId);
        if (!fn) continue;
        item.coverImage = useProxyCover
          ? `/mangadex-covers/${item.mangaId}/${encodeURIComponent(fn)}.256.jpg`
          : `https://uploads.mangadex.org/covers/${item.mangaId}/${encodeURIComponent(fn)}.256.jpg`;
      }
    }

    liveDropsCache = { expiresAt: Date.now() + LIVE_DROPS_TTL_MS, items };
  }
  return items;
}

export interface WeeklyReleaseInfo {
  weekday: Weekday;
  latestChapter?: string;
  chapterUrl?: string;
}

const WEEKDAY_CACHE_KEY = "anivault.weekdayCache.v2";
const WEEKDAY_TTL_MS = 24 * 60 * 60 * 1000;
const weekdayMemCache = new Map<string, { expiresAt: number; info: WeeklyReleaseInfo | null }>();

export async function inferWeeklyReleaseInfo(
  title: string,
  altTitle: string | undefined,
  contentType: ContentType
): Promise<WeeklyReleaseInfo | null> {
  const key = `${contentType}:${title.trim().toLowerCase()}`;
  const now = Date.now();
  const mem = weekdayMemCache.get(key);
  if (mem && mem.expiresAt > now) return mem.info;

  try {
    const raw = localStorage.getItem(WEEKDAY_CACHE_KEY);
    if (raw) {
      const disk = (JSON.parse(raw) as Record<string, { expiresAt: number; info: WeeklyReleaseInfo }>)[key];
      if (disk && disk.expiresAt > now && disk.info?.weekday) {
        weekdayMemCache.set(key, disk);
        return disk.info;
      }
    }
  } catch {
    // ignore storage errors
  }

  const manga = await findBestMangaDexManga(title, altTitle, contentType);
  let info: WeeklyReleaseInfo | null = null;

  if (manga) {
    const feedPath =
      `/manga/${manga.id}/feed?translatedLanguage[]=en` +
      "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica" +
      "&limit=1&order[readableAt]=desc";
    const feed = await fetchMangaDexJson<{ data?: MangaDexChapter[] }>(feedPath);
    const ch = feed?.data?.[0];
    const readableAt = ch?.attributes?.readableAt;
    if (ch && readableAt) {
      const ms = Date.parse(readableAt);
      if (!Number.isNaN(ms)) {
        const chNum = ch.attributes?.chapter?.trim();
        const ext = sanitizeExternalUrl(ch.attributes?.externalUrl);
        const chapterUrl =
          (ch.attributes?.pages ?? 0) > 0
            ? `https://mangadex.org/chapter/${ch.id}`
            : ext || `https://mangadex.org/title/${manga.id}`;
        info = {
          weekday: getWeekdayId(new Date(ms)),
          latestChapter: chNum ? `Ch. ${chNum}` : undefined,
          chapterUrl,
        };
      }
    }
  }

  // Only persist confirmed weekdays for 24h; avoid poisoning cache on transient failures
  weekdayMemCache.set(key, {
    expiresAt: Date.now() + (info ? WEEKDAY_TTL_MS : 2 * 60 * 1000),
    info,
  });

  if (info) {
    try {
      const raw = localStorage.getItem(WEEKDAY_CACHE_KEY);
      const disk = raw
        ? (JSON.parse(raw) as Record<string, { expiresAt: number; info: WeeklyReleaseInfo }>)
        : {};
      disk[key] = { expiresAt: Date.now() + WEEKDAY_TTL_MS, info };
      localStorage.setItem(WEEKDAY_CACHE_KEY, JSON.stringify(disk));
    } catch {
      // ignore quota errors
    }
  }

  return info;
}

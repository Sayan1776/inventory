import type { ContentType, ReleaseStatus } from "@/types/library";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

export interface AniListSuggestion {
  anilistId: number;
  title: string;
  altTitle?: string;
  contentType: ContentType;
  releaseStatus: ReleaseStatus;
  totalProgress: number | null;
  coverImage: string;
  bannerImage?: string;
  accentColor?: string;
  genre?: string;
  anilistUrl: string;
  format?: string;
  seasonYear?: number;
}

export interface AniListDiscoveryMedia extends AniListSuggestion {
  averageScore?: number | null;
  description?: string;
  popularity?: number;
}

export interface AiringScheduleItem {
  scheduleId: number;
  airingAt: number;
  episode: number;
  media: AniListDiscoveryMedia;
}

export interface RecommendationItem {
  media: AniListDiscoveryMedia;
  score: number;
  basedOnTitle?: string;
}

export interface AniListExternalLink {
  url: string;
  site: string;
  type?: string;
  language?: string | null;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const aniCache = new Map<string, { expiresAt: number; data: unknown }>();

async function postAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  cacheKey?: string
): Promise<T> {
  if (cacheKey) {
    const hit = aniCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data as T;
    }
  }

  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`AniList request returned HTTP ${res.status}`);
  }

  const json = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (json.errors?.length && !json.data) {
    throw new Error(json.errors[0]?.message || "AniList returned an error");
  }

  const data = json.data as T;
  if (cacheKey) {
    aniCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data });
  }
  return data;
}

function stripHtml(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned || undefined;
}

interface AniListRawMedia {
  id: number;
  type: "ANIME" | "MANGA";
  format?: string;
  status?: string;
  episodes?: number | null;
  chapters?: number | null;
  genres?: string[];
  siteUrl?: string;
  countryOfOrigin?: string;
  seasonYear?: number;
  averageScore?: number | null;
  popularity?: number;
  description?: string | null;
  isAdult?: boolean;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  };
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
    color?: string | null;
  };
  bannerImage?: string | null;
}

function mapReleaseStatus(
  status: string | undefined,
  contentType: ContentType
): ReleaseStatus {
  switch (status) {
    case "FINISHED":
      return "completed";
    case "NOT_YET_RELEASED":
      return "upcoming";
    case "HIATUS":
      return "hiatus";
    case "RELEASING":
      return contentType === "anime" ? "airing" : "ongoing";
    default:
      return contentType === "anime" ? "airing" : "ongoing";
  }
}

export function mapAniListMedia(media: AniListRawMedia): AniListSuggestion {
  const contentType: ContentType =
    media.type === "ANIME"
      ? "anime"
      : media.countryOfOrigin === "KR"
        ? "manhwa"
        : "manga";

  const primaryTitle =
    media.title?.english || media.title?.romaji || media.title?.native || "Untitled";
  const romaji = media.title?.romaji || undefined;
  const altTitle = romaji && romaji !== primaryTitle ? romaji : media.title?.native || undefined;

  return {
    anilistId: media.id,
    title: primaryTitle,
    altTitle,
    contentType,
    releaseStatus: mapReleaseStatus(media.status, contentType),
    totalProgress:
      contentType === "anime" ? (media.episodes ?? null) : (media.chapters ?? null),
    coverImage: media.coverImage?.extraLarge || media.coverImage?.large || "",
    bannerImage: media.bannerImage || undefined,
    accentColor: media.coverImage?.color || undefined,
    genre: media.genres?.slice(0, 3).join(", ") || undefined,
    anilistUrl:
      media.siteUrl ||
      `https://anilist.co/${contentType === "anime" ? "anime" : "manga"}/${media.id}`,
    format: media.format,
    seasonYear: media.seasonYear,
  };
}

export async function searchAniListMedia(
  query: string,
  filterType?: ContentType
): Promise<AniListSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const gql = `
    query ($search: String, $type: MediaType, $country: CountryCode) {
      Page(page: 1, perPage: 8) {
        media(
          search: $search
          type: $type
          countryOfOrigin: $country
          sort: POPULARITY_DESC
          isAdult: false
        ) {
          id
          type
          format
          status
          episodes
          chapters
          genres
          siteUrl
          countryOfOrigin
          seasonYear
          title {
            romaji
            english
            native
          }
          coverImage {
            extraLarge
            large
            color
          }
          bannerImage
        }
      }
    }
  `;

  const variables: Record<string, string | undefined> = {
    search: trimmed,
  };
  if (filterType === "anime") {
    variables.type = "ANIME";
  } else if (filterType === "manga") {
    variables.type = "MANGA";
  } else if (filterType === "manhwa") {
    variables.type = "MANGA";
    variables.country = "KR";
  }

  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query: gql, variables }),
  });

  if (!res.ok) {
    throw new Error(`AniList search returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const list: AniListRawMedia[] = json?.data?.Page?.media ?? [];
  return list.map(mapAniListMedia);
}

export function mapAniListDiscoveryMedia(media: AniListRawMedia): AniListDiscoveryMedia {
  return {
    ...mapAniListMedia(media),
    averageScore: media.averageScore ?? null,
    popularity: media.popularity,
    description: stripHtml(media.description),
  };
}

export async function fetchWeeklyAnimeSchedule(
  startUnix: number,
  endUnix: number
): Promise<AiringScheduleItem[]> {
  const cacheKey = `schedule:${Math.floor(startUnix / 300)}:${Math.floor(endUnix / 300)}`;
  const gql = `
    query ($page: Int, $greater: Int, $lesser: Int) {
      Page(page: $page, perPage: 50) {
        pageInfo {
          hasNextPage
        }
        airingSchedules(airingAt_greater: $greater, airingAt_lesser: $lesser, sort: TIME) {
          id
          airingAt
          episode
          media {
            id
            type
            format
            status
            episodes
            genres
            siteUrl
            countryOfOrigin
            seasonYear
            averageScore
            popularity
            description(asHtml: false)
            isAdult
            title {
              romaji
              english
              native
            }
            coverImage {
              extraLarge
              large
              color
            }
            bannerImage
          }
        }
      }
    }
  `;

  type ScheduleResp = {
    Page?: {
      pageInfo?: { hasNextPage?: boolean };
      airingSchedules?: Array<{
        id: number;
        airingAt: number;
        episode: number;
        media?: AniListRawMedia | null;
      }>;
    };
  };

  const results: AiringScheduleItem[] = [];
  for (let page = 1; page <= 2; page++) {
    const data = await postAniList<ScheduleResp>(
      gql,
      { page, greater: startUnix, lesser: endUnix },
      `${cacheKey}:p${page}`
    );
    const list = data?.Page?.airingSchedules ?? [];
    for (const row of list) {
      if (!row.media || row.media.isAdult) continue;
      results.push({
        scheduleId: row.id,
        airingAt: row.airingAt,
        episode: row.episode,
        media: mapAniListDiscoveryMedia(row.media),
      });
    }
    if (!data?.Page?.pageInfo?.hasNextPage) break;
  }

  return results;
}

export async function fetchDiscoveryMedia(opts: {
  format: ContentType | "all";
  mode: "trending" | "top_rated" | "releasing";
  genre?: string;
  perPage?: number;
}): Promise<AniListDiscoveryMedia[]> {
  const { format, mode, genre, perPage = 24 } = opts;
  const cacheKey = `discover:${format}:${mode}:${genre || "all"}:${perPage}`;
  const gql = `
    query ($type: MediaType, $country: CountryCode, $status: MediaStatus, $genre: String, $sort: [MediaSort], $perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(
          type: $type
          countryOfOrigin: $country
          status: $status
          genre: $genre
          sort: $sort
          isAdult: false
        ) {
          id
          type
          format
          status
          episodes
          chapters
          genres
          siteUrl
          countryOfOrigin
          seasonYear
          averageScore
          popularity
          description(asHtml: false)
          isAdult
          title {
            romaji
            english
            native
          }
          coverImage {
            extraLarge
            large
            color
          }
          bannerImage
        }
      }
    }
  `;

  const sort =
    mode === "top_rated"
      ? ["SCORE_DESC", "POPULARITY_DESC"]
      : mode === "releasing"
        ? ["TRENDING_DESC", "POPULARITY_DESC"]
        : ["TRENDING_DESC", "SCORE_DESC"];

  const variables: Record<string, unknown> = {
    perPage,
    sort,
  };
  if (mode === "releasing") variables.status = "RELEASING";
  if (genre && genre !== "all") variables.genre = genre;

  if (format === "anime") {
    variables.type = "ANIME";
  } else if (format === "manga") {
    variables.type = "MANGA";
    variables.country = "JP";
  } else if (format === "manhwa") {
    variables.type = "MANGA";
    variables.country = "KR";
  }

  const data = await postAniList<{ Page?: { media?: AniListRawMedia[] } }>(
    gql,
    variables,
    cacheKey
  );
  return (data?.Page?.media ?? [])
    .filter((m) => !m.isAdult)
    .map(mapAniListDiscoveryMedia);
}

export async function fetchVaultRecommendations(
  seeds: Array<{ anilistId: number; title: string; rating?: number | null }>,
  filterType: ContentType | "all",
  excludeIds: Set<number>,
  excludeTitles: Set<string>
): Promise<RecommendationItem[]> {
  const uniqueSeeds = seeds
    .filter((s) => Number.isFinite(s.anilistId))
    .slice(0, 5);
  if (uniqueSeeds.length === 0) return [];

  const seedIds = uniqueSeeds.map((s) => s.anilistId);
  const seedTitleById = new Map(uniqueSeeds.map((s) => [s.anilistId, s.title]));
  const cacheKey = `recs:${seedIds.join(",")}:${filterType}`;

  const gql = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 6) {
        media(id_in: $ids, isAdult: false) {
          id
          title {
            english
            romaji
            native
          }
          recommendations(perPage: 10, sort: RATING_DESC) {
            nodes {
              rating
              mediaRecommendation {
                id
                type
                format
                status
                episodes
                chapters
                genres
                siteUrl
                countryOfOrigin
                seasonYear
                averageScore
                popularity
                description(asHtml: false)
                isAdult
                title {
                  romaji
                  english
                  native
                }
                coverImage {
                  extraLarge
                  large
                  color
                }
                bannerImage
              }
            }
          }
        }
      }
    }
  `;

  type RecResp = {
    Page?: {
      media?: Array<{
        id: number;
        title?: { english?: string | null; romaji?: string | null; native?: string | null };
        recommendations?: {
          nodes?: Array<{
            rating?: number | null;
            mediaRecommendation?: AniListRawMedia | null;
          }>;
        };
      }>;
    };
  };

  const data = await postAniList<RecResp>(gql, { ids: seedIds }, cacheKey);
  const byRecId = new Map<number, RecommendationItem>();

  for (const source of data?.Page?.media ?? []) {
    const sourceTitle =
      seedTitleById.get(source.id) ||
      source.title?.english ||
      source.title?.romaji ||
      "your library";
    for (const node of source.recommendations?.nodes ?? []) {
      const raw = node.mediaRecommendation;
      if (!raw || raw.isAdult) continue;
      const mapped = mapAniListDiscoveryMedia(raw);
      if (filterType !== "all" && mapped.contentType !== filterType) continue;
      if (excludeIds.has(mapped.anilistId)) continue;
      if (excludeTitles.has(mapped.title.trim().toLowerCase())) continue;

      const voteScore = Math.max(1, node.rating ?? 1);
      const existing = byRecId.get(mapped.anilistId);
      if (existing) {
        existing.score += voteScore + 15;
      } else {
        byRecId.set(mapped.anilistId, {
          media: mapped,
          score: voteScore + ((mapped.averageScore ?? 0) > 75 ? 5 : 0),
          basedOnTitle: sourceTitle,
        });
      }
    }
  }

  return Array.from(byRecId.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 24);
}

export interface AniListSeasonCandidate extends AniListSuggestion {
  suggestedLabel: string;
  isMainFormat: boolean;
  isDirectChain: boolean;
}

interface AniListRelationEdge {
  relationType?: string;
  node?: AniListRawMedia | null;
}

interface AniListMediaWithRelations extends AniListRawMedia {
  relations?: {
    edges?: AniListRelationEdge[];
  };
}

const MAIN_ANIME_FORMATS = new Set(["TV", "TV_SHORT", "ONA"]);
const MAIN_MANGA_FORMATS = new Set(["MANGA", "NOVEL"]);

export function deriveSeasonLabel(
  itemTitle: string,
  seriesTitle: string,
  index: number,
  contentType: ContentType
): string {
  const cleanItem = itemTitle.trim();
  const cleanSeries = seriesTitle.trim();
  if (cleanItem.toLowerCase().startsWith(cleanSeries.toLowerCase())) {
    const rest = cleanItem
      .slice(cleanSeries.length)
      .replace(/^[\s:–—-]+/, "")
      .trim();
    if (rest.length > 0) return rest;
  }
  return index === 0
    ? contentType === "anime"
      ? "Season 1"
      : "Part 1"
    : cleanItem || (contentType === "anime" ? `Season ${index + 1}` : `Part ${index + 1}`);
}

export async function fetchAniListSeasonChain(
  seedMediaId: number
): Promise<{ seriesTitle: string; seasons: AniListSeasonCandidate[] }> {
  const gql = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 25) {
        media(id_in: $ids, isAdult: false) {
          id
          type
          format
          status
          episodes
          chapters
          genres
          siteUrl
          countryOfOrigin
          seasonYear
          title {
            romaji
            english
            native
          }
          coverImage {
            extraLarge
            large
            color
          }
          bannerImage
          relations {
            edges {
              relationType
              node {
                id
                type
                format
                status
                episodes
                chapters
                genres
                siteUrl
                countryOfOrigin
                seasonYear
                title {
                  romaji
                  english
                  native
                }
                coverImage {
                  extraLarge
                  large
                  color
                }
                bannerImage
              }
            }
          }
        }
      }
    }
  `;

  const byId = new Map<number, AniListRawMedia>();
  const directChainIds = new Set<number>([seedMediaId]);
  const extraRelatedIds = new Set<number>();
  const nextIds = new Set<number>([seedMediaId]);
  const fetchedIds = new Set<number>();
  const edges: Array<[number, number]> = [];
  let rootMediaType: "ANIME" | "MANGA" | null = null;

  for (let hop = 0; hop < 6 && nextIds.size > 0 && byId.size < 24; hop++) {
    const batch = Array.from(nextIds).slice(0, 20);
    nextIds.clear();
    batch.forEach((id) => fetchedIds.add(id));

    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ query: gql, variables: { ids: batch } }),
    });

    if (!res.ok) {
      throw new Error(`AniList relation lookup returned HTTP ${res.status}`);
    }

    const json = await res.json();
    const list: AniListMediaWithRelations[] = json?.data?.Page?.media ?? [];

    for (const item of list) {
      if (!rootMediaType) rootMediaType = item.type;
      if (item.type !== rootMediaType) continue;
      byId.set(item.id, item);

      for (const edge of item.relations?.edges ?? []) {
        const rel = edge.relationType;
        const node = edge.node;
        if (!node || node.type !== rootMediaType) continue;

        if (rel === "PREQUEL" || rel === "SEQUEL") {
          if (!byId.has(node.id)) {
            byId.set(node.id, node);
          }
          directChainIds.add(node.id);
          extraRelatedIds.delete(node.id);
          if (rel === "SEQUEL") {
            edges.push([item.id, node.id]);
          } else {
            edges.push([node.id, item.id]);
          }
          if (!fetchedIds.has(node.id) && byId.size < 24) {
            nextIds.add(node.id);
          }
        } else if (
          (rel === "SIDE_STORY" || rel === "ALTERNATIVE" || rel === "PARENT" || rel === "SPIN_OFF") &&
          extraRelatedIds.size < 10 &&
          !directChainIds.has(node.id)
        ) {
          if (!byId.has(node.id)) {
            byId.set(node.id, node);
            extraRelatedIds.add(node.id);
          }
        }
      }
    }
  }

  // Topological sort (prequel -> sequel), breaking ties by seasonYear then id
  const nodes = Array.from(byId.values());
  const inDegree = new Map<number, number>();
  const adj = new Map<number, Set<number>>();
  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, new Set());
  }
  for (const [from, to] of edges) {
    if (!adj.has(from) || !adj.has(to) || from === to) continue;
    const set = adj.get(from)!;
    if (!set.has(to)) {
      set.add(to);
      inDegree.set(to, (inDegree.get(to) ?? 0) + 1);
    }
  }

  const compareNodes = (a: AniListRawMedia, b: AniListRawMedia) =>
    (a.seasonYear ?? 9999) - (b.seasonYear ?? 9999) || a.id - b.id;

  const queue = nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).sort(compareNodes);
  const ordered: AniListRawMedia[] = [];
  const seen = new Set<number>();

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (seen.has(curr.id)) continue;
    seen.add(curr.id);
    ordered.push(curr);

    for (const nxtId of adj.get(curr.id) ?? []) {
      const nextDeg = (inDegree.get(nxtId) ?? 1) - 1;
      inDegree.set(nxtId, nextDeg);
      if (nextDeg === 0) {
        const nxtNode = byId.get(nxtId);
        if (nxtNode) {
          queue.push(nxtNode);
          queue.sort(compareNodes);
        }
      }
    }
  }

  // Fallback for any cycles
  for (const n of nodes.sort(compareNodes)) {
    if (!seen.has(n.id)) ordered.push(n);
  }

  const mapped = ordered.map(mapAniListMedia);
  const primaryMain =
    mapped.find(
      (m) =>
        directChainIds.has(m.anilistId) &&
        (m.contentType === "anime"
          ? MAIN_ANIME_FORMATS.has(m.format || "TV")
          : MAIN_MANGA_FORMATS.has(m.format || "MANGA"))
    ) || mapped[0];
  const seriesTitle = primaryMain?.title || "Untitled";

  const seasons: AniListSeasonCandidate[] = mapped.map((m, idx) => {
    const isDirectChain = directChainIds.has(m.anilistId);
    const isMainFormat =
      isDirectChain &&
      (m.contentType === "anime"
        ? MAIN_ANIME_FORMATS.has(m.format || "TV")
        : MAIN_MANGA_FORMATS.has(m.format || "MANGA"));

    return {
      ...m,
      suggestedLabel: deriveSeasonLabel(m.title, seriesTitle, idx, m.contentType),
      isMainFormat,
      isDirectChain,
    };
  });

  return { seriesTitle, seasons };
}

export async function fetchAniListExternalLinks(
  anilistId: number
): Promise<AniListExternalLink[]> {
  const gql = `
    query ($id: Int) {
      Media(id: $id) {
        externalLinks {
          url
          site
          type
          language
        }
      }
    }
  `;

  type ExtResp = {
    Media?: {
      externalLinks?: Array<{
        url?: string | null;
        site?: string | null;
        type?: string | null;
        language?: string | null;
      }>;
    };
  };

  try {
    const data = await postAniList<ExtResp>(gql, { id: anilistId }, `ext:${anilistId}`);
    const links = data?.Media?.externalLinks ?? [];
    return links
      .filter((item): item is { url: string; site: string; type?: string | null; language?: string | null } =>
        Boolean(item?.url && item?.site && /^https?:\/\//i.test(item.url))
      )
      .map((item) => ({
        url: item.url,
        site: item.site,
        type: item.type || undefined,
        language: item.language ?? null,
      }));
  } catch {
    return [];
  }
}

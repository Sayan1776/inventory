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

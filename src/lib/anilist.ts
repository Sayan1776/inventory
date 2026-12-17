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

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Clock,
  Compass,
  ExternalLink,
  Flame,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  fetchDiscoveryMedia,
  fetchVaultRecommendations,
  fetchWeeklyAnimeSchedule,
  searchAniListMedia,
  type AiringScheduleItem,
  type AniListDiscoveryMedia,
  type AniListSuggestion,
  type RecommendationItem,
} from "@/lib/anilist";
import { coverVars } from "@/lib/colors";
import { cn } from "@/lib/utils";
import {
  CONTENT_TYPES,
  getMangaReadUrl,
  getReleaseLabel,
  getWeekdayId,
  isReadableFormat,
  WEEKDAYS,
  type AniVaultTab,
  type ContentType,
  type LibraryEntry,
  type Weekday,
} from "@/types/library";

type RecMode = "for_you" | "trending" | "top_rated";

interface AniVaultViewProps {
  entries: LibraryEntry[];
  tab: AniVaultTab;
  searchQuery: string;
  onClearSearch: () => void;
  onOpenDetail: (entry: LibraryEntry) => void;
  onIncrement: (entry: LibraryEntry) => Promise<void>;
  onQuickPlan: (media: AniListSuggestion) => Promise<void>;
  onOpenAddWithPrefill: (media: AniListSuggestion) => void;
}

const GENRE_OPTIONS = [
  "all",
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Fantasy",
  "Horror",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
];

interface DaySlot {
  index: number;
  weekdayId: Weekday;
  isToday: boolean;
  label: string;
  shortLabel: string;
  dateLabel: string;
  startUnix: number;
  endUnix: number;
}

function buildWeekDays(): DaySlot[] {
  const now = new Date();
  const baseMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const slots: DaySlot[] = [];

  for (let i = 0; i < 7; i++) {
    const start = new Date(baseMidnight);
    start.setDate(baseMidnight.getDate() + i);
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    const weekdayId = getWeekdayId(start);
    const wd = WEEKDAYS.find((w) => w.id === weekdayId)!;
    const dateLabel = start.toLocaleDateString(undefined, { month: "short", day: "numeric" });

    slots.push({
      index: i,
      weekdayId,
      isToday: i === 0,
      label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : wd.label,
      shortLabel: i === 0 ? "Today" : wd.shortLabel,
      dateLabel,
      startUnix: Math.floor(start.getTime() / 1000),
      endUnix: Math.floor(end.getTime() / 1000) - 1,
    });
  }
  return slots;
}

function formatAiringClock(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatCountdown(unixSeconds: number): { text: string; aired: boolean } {
  const diffSec = unixSeconds - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) {
    const agoMins = Math.abs(Math.floor(diffSec / 60));
    if (agoMins < 60) return { text: agoMins <= 2 ? "Just aired" : `${agoMins}m ago`, aired: true };
    const agoHrs = Math.floor(agoMins / 60);
    if (agoHrs < 24) return { text: `${agoHrs}h ago`, aired: true };
    return { text: "Aired", aired: true };
  }
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return { text: `in ${Math.max(1, mins)}m`, aired: false };
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) {
    return { text: remMins > 0 ? `in ${hrs}h ${remMins}m` : `in ${hrs}h`, aired: false };
  }
  const days = Math.floor(hrs / 24);
  return { text: `in ${days}d ${hrs % 24}h`, aired: false };
}

export function AniVaultView({
  entries,
  tab,
  searchQuery,
  onClearSearch,
  onOpenDetail,
  onIncrement,
  onQuickPlan,
  onOpenAddWithPrefill,
}: AniVaultViewProps) {
  const [formatFilter, setFormatFilter] = useState<ContentType | "all">("all");
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [myVaultOnly, setMyVaultOnly] = useState(false);

  // Schedule state
  const [scheduleItems, setScheduleItems] = useState<AiringScheduleItem[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [ongoingReading, setOngoingReading] = useState<AniListDiscoveryMedia[]>([]);
  const [readingFeedLoading, setReadingFeedLoading] = useState(false);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);

  // Recommendations state
  const [recMode, setRecMode] = useState<RecMode>("for_you");
  const [recGenre, setRecGenre] = useState<string>("all");
  const [vaultRecs, setVaultRecs] = useState<RecommendationItem[]>([]);
  const [discoverList, setDiscoverList] = useState<AniListDiscoveryMedia[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [recRefreshKey, setRecRefreshKey] = useState(0);

  // Live AniList search state when searching inside AniVault realm
  const [searchResults, setSearchResults] = useState<AniListSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Interactive feedback & preview
  const [addingId, setAddingId] = useState<number | null>(null);
  const [previewMedia, setPreviewMedia] = useState<{
    media: AniListDiscoveryMedia;
    reason?: string;
    episodeNote?: string;
  } | null>(null);

  const weekDays = useMemo(() => buildWeekDays(), []);
  const selectedDay = weekDays[selectedDayIndex] || weekDays[0];
  const trimmedSearch = searchQuery.trim();

  // Vault lookup helpers
  const { byAniListId, idSet, titleSet } = useMemo(() => {
    const idMap = new Map<number, LibraryEntry>();
    const ids = new Set<number>();
    const titles = new Set<string>();

    for (const e of entries) {
      titles.add(e.title.trim().toLowerCase());
      if (e.altTitle) titles.add(e.altTitle.trim().toLowerCase());
      if (e.anilistId) {
        idMap.set(e.anilistId, e);
        ids.add(e.anilistId);
      }
      for (const s of e.seasons || []) {
        if (s.anilistId) {
          idMap.set(s.anilistId, e);
          ids.add(s.anilistId);
        }
      }
    }
    return { byAniListId: idMap, idSet: ids, titleSet: titles };
  }, [entries]);

  const matchVaultEntry = (media: Pick<AniListSuggestion, "anilistId" | "title">): LibraryEntry | null => {
    const byId = byAniListId.get(media.anilistId);
    if (byId) return byId;
    const norm = media.title.trim().toLowerCase();
    return entries.find((e) => e.title.trim().toLowerCase() === norm) || null;
  };

  // Top user taste signals: prioritized by current formatFilter
  const { seedEntries, topGenres } = useMemo(() => {
    const scored = entries
      .filter((e) => Boolean(e.anilistId) && e.personalStatus !== "dropped")
      .sort((a, b) => {
        const scoreDiff = (b.rating ?? 0) - (a.rating ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        const aDone = a.personalStatus === "completed" || a.personalStatus === "in_progress" ? 1 : 0;
        const bDone = b.personalStatus === "completed" || b.personalStatus === "in_progress" ? 1 : 0;
        if (bDone !== aDone) return bDone - aDone;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });

    const ordered =
      formatFilter === "all"
        ? scored
        : [
            ...scored.filter((e) => e.contentType === formatFilter),
            ...scored.filter((e) => e.contentType !== formatFilter),
          ];

    const candidates = ordered.map((e) => ({
      anilistId: e.anilistId as number,
      title: e.title,
      rating: e.rating,
    }));

    const genreWeights = new Map<string, number>();
    for (const e of entries) {
      if (!e.genre || e.personalStatus === "dropped") continue;
      if (formatFilter !== "all" && e.contentType !== formatFilter) continue;
      const weight = (e.rating ?? 6) + (e.personalStatus === "completed" ? 2 : 0);
      for (const raw of e.genre.split(",")) {
        const g = raw.trim();
        if (!g) continue;
        genreWeights.set(g, (genreWeights.get(g) ?? 0) + weight);
      }
    }
    const sortedGenres = Array.from(genreWeights.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([g]) => g);

    return { seedEntries: candidates, topGenres: sortedGenres };
  }, [entries, formatFilter]);

  // Live AniList Search when user types in AniVault search bar
  useEffect(() => {
    if (trimmedSearch.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);
    const timer = window.setTimeout(() => {
      void searchAniListMedia(trimmedSearch, formatFilter === "all" ? undefined : formatFilter)
        .then((res) => {
          if (!cancelled) setSearchResults(res);
        })
        .catch((err) => {
          if (!cancelled) {
            setSearchError(err instanceof Error ? err.message : "Could not search AniList.");
          }
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmedSearch, formatFilter]);

  // Fetch 7-day anime schedule
  useEffect(() => {
    if (tab !== "schedule") return;
    let cancelled = false;
    const startUnix = weekDays[0].startUnix;
    const endUnix = weekDays[weekDays.length - 1].endUnix;

    setScheduleLoading(true);
    setScheduleError(null);
    void fetchWeeklyAnimeSchedule(startUnix, endUnix)
      .then((items) => {
        if (!cancelled) setScheduleItems(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setScheduleError(err instanceof Error ? err.message : "Could not load airing schedule.");
        }
      })
      .finally(() => {
        if (!cancelled) setScheduleLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, weekDays, scheduleRefreshKey]);

  // Fetch ongoing Manga/Manhwa for Schedule tab
  useEffect(() => {
    if (tab !== "schedule" || formatFilter === "anime") return;
    let cancelled = false;
    setReadingFeedLoading(true);

    const run = async () => {
      try {
        if (formatFilter === "manga" || formatFilter === "manhwa") {
          return await fetchDiscoveryMedia({
            format: formatFilter,
            mode: "releasing",
            perPage: 10,
          });
        }
        const [manhwaList, mangaList] = await Promise.all([
          fetchDiscoveryMedia({ format: "manhwa", mode: "releasing", perPage: 5 }),
          fetchDiscoveryMedia({ format: "manga", mode: "releasing", perPage: 5 }),
        ]);
        const interleaved: AniListDiscoveryMedia[] = [];
        const maxLen = Math.max(mangaList.length, manhwaList.length);
        for (let i = 0; i < maxLen; i++) {
          if (manhwaList[i]) interleaved.push(manhwaList[i]);
          if (mangaList[i]) interleaved.push(mangaList[i]);
        }
        return interleaved;
      } catch {
        return [] as AniListDiscoveryMedia[];
      }
    };

    void run().then((list) => {
      if (!cancelled) {
        setOngoingReading(list);
        setReadingFeedLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tab, formatFilter, scheduleRefreshKey]);

  // Fetch Recommendations
  useEffect(() => {
    if (tab !== "recommendations") return;
    let cancelled = false;
    setRecLoading(true);
    setRecError(null);

    const loadRecs = async () => {
      const genreArg =
        recGenre !== "all"
          ? recGenre
          : recMode === "for_you" && topGenres.length > 0
            ? topGenres[0]
            : undefined;

      const discoverMode =
        recMode === "top_rated" ? "top_rated" : recMode === "trending" ? "trending" : "top_rated";

      const [recs, discover] = await Promise.all([
        recMode === "for_you" && seedEntries.length > 0
          ? fetchVaultRecommendations(seedEntries, formatFilter, idSet, titleSet)
          : Promise.resolve([] as RecommendationItem[]),
        fetchDiscoveryMedia({
          format: formatFilter,
          mode: discoverMode,
          genre: genreArg,
          perPage: 25,
        }),
      ]);

      const filteredRecs =
        recGenre === "all"
          ? recs
          : recs.filter((r) =>
              (r.media.genre || "").toLowerCase().includes(recGenre.toLowerCase())
            );

      const cleanDiscover = discover.filter((item) => {
        if (recMode === "for_you" && (idSet.has(item.anilistId) || titleSet.has(item.title.trim().toLowerCase()))) {
          return false;
        }
        return true;
      });

      return { recs: filteredRecs, discover: cleanDiscover };
    };

    void loadRecs()
      .then(({ recs, discover }) => {
        if (!cancelled) {
          setVaultRecs(recs);
          setDiscoverList(discover);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRecError(err instanceof Error ? err.message : "Could not load recommendations.");
        }
      })
      .finally(() => {
        if (!cancelled) setRecLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, recMode, formatFilter, recGenre, seedEntries, topGenres, idSet, titleSet, recRefreshKey]);

  const dayAnimeItems = useMemo(() => {
    if (formatFilter === "manga" || formatFilter === "manhwa") return [];
    return scheduleItems.filter((item) => {
      if (item.airingAt < selectedDay.startUnix || item.airingAt > selectedDay.endUnix) {
        return false;
      }
      if (myVaultOnly && !matchVaultEntry(item.media)) {
        return false;
      }
      return true;
    });
  }, [scheduleItems, selectedDay, formatFilter, myVaultOnly, entries, byAniListId]);

  const dayCountByIndex = useMemo(() => {
    return weekDays.map((day) => {
      const animeCount =
        formatFilter === "manga" || formatFilter === "manhwa"
          ? 0
          : scheduleItems.filter(
              (item) =>
                item.airingAt >= day.startUnix &&
                item.airingAt <= day.endUnix &&
                (!myVaultOnly || Boolean(matchVaultEntry(item.media)))
            ).length;
      const readingCount =
        formatFilter === "anime"
          ? 0
          : entries.filter(
              (e) =>
                isReadableFormat(e.contentType) &&
                (formatFilter === "all" || e.contentType === formatFilter) &&
                e.personalStatus !== "completed" &&
                e.personalStatus !== "dropped" &&
                e.releaseDay === day.weekdayId
            ).length;
      return animeCount + readingCount;
    });
  }, [weekDays, scheduleItems, entries, formatFilter, myVaultOnly, byAniListId]);

  const scheduledReadingForDay = useMemo(() => {
    if (formatFilter === "anime") return [];
    return entries.filter(
      (e) =>
        isReadableFormat(e.contentType) &&
        (formatFilter === "all" || e.contentType === formatFilter) &&
        e.personalStatus !== "completed" &&
        e.personalStatus !== "dropped" &&
        e.releaseDay === selectedDay.weekdayId
    );
  }, [entries, formatFilter, selectedDay]);

  // Hero Spotlights
  const scheduleSpotlight = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    const pool = dayAnimeItems.length > 0 ? dayAnimeItems : scheduleItems;
    if (pool.length === 0) return null;
    const upcomingVault = pool.find((item) => item.airingAt >= nowSec && Boolean(matchVaultEntry(item.media)));
    if (upcomingVault) return upcomingVault;
    const anyVault = pool.find((item) => Boolean(matchVaultEntry(item.media)));
    if (anyVault) return anyVault;
    return pool.find((item) => item.airingAt >= nowSec) || pool[0];
  }, [dayAnimeItems, scheduleItems, entries, byAniListId]);

  const recSpotlight = useMemo<{
    media: AniListDiscoveryMedia;
    reason?: string;
  } | null>(() => {
    if (recMode === "for_you" && vaultRecs.length > 0) {
      const top = vaultRecs[0];
      return {
        media: top.media,
        reason: top.basedOnTitle ? `Because you liked ${top.basedOnTitle}` : "Top pick for your vault",
      };
    }
    if (discoverList.length > 0) {
      return {
        media: discoverList[0],
        reason:
          recMode === "trending"
            ? "Trending on AniList right now"
            : topGenres.length > 0 && recMode === "for_you"
              ? `Top ${topGenres[0]} pick`
              : "Highest rated on AniList",
      };
    }
    return null;
  }, [recMode, vaultRecs, discoverList, topGenres]);

  const handleQuickPlanClick = async (media: AniListSuggestion) => {
    setAddingId(media.anilistId);
    try {
      await onQuickPlan(media);
    } finally {
      setAddingId(null);
    }
  };

  const renderPosterCard = (
    media: AniListDiscoveryMedia,
    options?: { subtitle?: string }
  ) => {
    const vaultMatch = matchVaultEntry(media);
    const meta = CONTENT_TYPES[media.contentType];
    const busy = addingId === media.anilistId;

    return (
      <article
        key={media.anilistId}
        style={coverVars(media.accentColor)}
        className="cover-tone group flex flex-col gap-2"
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-[14px] bg-[var(--bg-surface)] ring-1 ring-[var(--border-subtle)] transition-colors duration-200 group-hover:ring-[var(--border-strong)]">
          <button
            type="button"
            onClick={() =>
              vaultMatch
                ? onOpenDetail(vaultMatch)
                : setPreviewMedia({ media, reason: options?.subtitle })
            }
            aria-label={`Inspect ${media.title}`}
            className="block h-full w-full cursor-pointer text-left"
          >
            {media.coverImage ? (
              <img
                src={media.coverImage}
                alt={media.title}
                loading="lazy"
                className="av-poster-img h-full w-full object-cover"
              />
            ) : (
              <div className="font-display flex h-full w-full items-center justify-center p-3 text-center text-[18px] font-semibold text-[var(--ink-secondary)]">
                {media.title}
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/65 via-black/15 to-transparent"
            />
          </button>

          {media.averageScore ? (
            <span className="num pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11.5px] font-semibold text-white">
              <Star className="h-3 w-3 fill-current text-[var(--st-on_hold)]" />
              {media.averageScore}%
            </span>
          ) : null}

          {vaultMatch ? (
            <button
              type="button"
              onClick={() => onOpenDetail(vaultMatch)}
              aria-label={`Open ${media.title} in My-Vault`}
              className="absolute right-2.5 top-2.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-black/80 px-2.5 text-[11.5px] font-medium text-white transition-colors hover:bg-black"
            >
              <Check className="h-3 w-3 text-[var(--st-completed)]" />
              <span>Saved</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation();
                void handleQuickPlanClick(media);
              }}
              aria-label={`Add ${media.title} to Planned`}
              className="absolute bottom-2.5 right-2.5 inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--action)] px-2.5 text-[12px] font-semibold text-[var(--action-fg)] opacity-0 shadow-lg transition-opacity duration-150 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              )}
              <span>Plan</span>
            </button>
          )}
        </div>

        <div className="min-w-0 space-y-0.5 px-0.5">
          <button
            type="button"
            onClick={() =>
              vaultMatch
                ? onOpenDetail(vaultMatch)
                : setPreviewMedia({ media, reason: options?.subtitle })
            }
            className="block w-full cursor-pointer text-left"
          >
            <h3 className="truncate text-[14px] font-semibold leading-snug text-[var(--ink-primary)] group-hover:underline">
              {media.title}
            </h3>
          </button>

          <p className="truncate text-[12px] text-[var(--ink-muted)]">
            {meta.label}
            {media.totalProgress ? ` (${media.totalProgress} ${meta.unitLabel})` : ""}
            {media.seasonYear ? ` · ${media.seasonYear}` : ""}
          </p>

          {options?.subtitle && (
            <p className="truncate text-[12px] font-medium text-[var(--tone)]">
              {options.subtitle}
            </p>
          )}
        </div>
      </article>
    );
  };

  const previewVaultMatch = previewMedia ? matchVaultEntry(previewMedia.media) : null;
  const remainingVaultRecs = recMode === "for_you" && vaultRecs.length > 0 ? vaultRecs.slice(1) : [];
  const remainingDiscover =
    recMode !== "for_you" || vaultRecs.length === 0 ? discoverList.slice(1) : discoverList;

  return (
    <div className="pb-6">
      {/* Live Search Results Mode inside AniVault */}
      {trimmedSearch.length >= 2 && (
        <section className="mx-auto max-w-[1360px] space-y-5 px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-[26px] font-semibold tracking-[-0.03em]">
                AniList matches for &ldquo;{trimmedSearch}&rdquo;
              </h1>
              <p className="text-[13.5px] text-[var(--ink-secondary)]">
                Search anime, manga, and manhwa directly on AniList.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={onClearSearch}>
              Clear search
            </Button>
          </div>

          {searchLoading ? (
            <div className="flex items-center gap-2.5 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[14px] text-[var(--ink-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Searching AniList…</span>
            </div>
          ) : searchError ? (
            <div className="rounded-[var(--r-lg)] border border-[var(--accent-danger)] bg-[var(--bg-surface)] p-4 text-[13.5px] text-[var(--accent-danger)]">
              {searchError}
            </div>
          ) : searchResults.length === 0 ? (
            <div className="rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
              <Search className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
              <p className="font-display mt-2 text-[18px] font-semibold">No AniList matches</p>
              <p className="mt-1 text-[13.5px] text-[var(--ink-secondary)]">
                Try another title or clear the format filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {searchResults.map((s) =>
                renderPosterCard({
                  ...s,
                  averageScore: null,
                })
              )}
            </div>
          )}
        </section>
      )}

      {/* ================= EDITORIAL HERO SPOTLIGHT ================= */}
      {trimmedSearch.length < 2 && tab === "schedule" && scheduleSpotlight && (
        <section
          aria-label="Broadcast spotlight"
          style={coverVars(scheduleSpotlight.media.accentColor)}
          className="cover-tone relative isolate overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        >
          {(scheduleSpotlight.media.bannerImage || scheduleSpotlight.media.coverImage) && (
            <img
              src={scheduleSpotlight.media.bannerImage || scheduleSpotlight.media.coverImage}
              alt=""
              aria-hidden="true"
              decoding="async"
              className={cn(
                "pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-center",
                scheduleSpotlight.media.bannerImage
                  ? "av-hero-backdrop opacity-70"
                  : "av-hero-backdrop-blur scale-125 opacity-45 blur-xl"
              )}
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background: [
                "linear-gradient(90deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 90%, transparent) 38%, color-mix(in oklab, var(--bg-canvas) 45%, transparent) 78%, var(--bg-canvas) 100%)",
                "linear-gradient(0deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 62%, transparent) 34%, transparent 75%)",
              ].join(", "),
            }}
          />

          <div className="relative mx-auto flex min-h-[268px] max-w-[1360px] flex-col justify-end gap-5 px-4 pb-8 pt-10 sm:min-h-[310px] sm:px-6 lg:px-10 lg:pb-10">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[var(--ink-secondary)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--tone)]" aria-hidden="true" />
                  <span>Broadcast spotlight</span>
                  <span className="num rounded-full bg-[color-mix(in_oklab,var(--tone)_18%,transparent)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--tone)]">
                    Episode {scheduleSpotlight.episode} {formatCountdown(scheduleSpotlight.airingAt).text}
                  </span>
                  <span className="num text-[var(--ink-muted)]">
                    {formatAiringClock(scheduleSpotlight.airingAt)}
                  </span>
                </div>

                <h1 className="font-display line-clamp-2 text-[clamp(1.9rem,4.2vw,3.15rem)] font-semibold leading-[1.02] tracking-[-0.035em] head-balance text-[var(--ink-primary)]">
                  {scheduleSpotlight.media.title}
                </h1>

                {scheduleSpotlight.media.description && (
                  <p className="line-clamp-2 max-w-[62ch] text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {scheduleSpotlight.media.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {(() => {
                  const vaultMatch = matchVaultEntry(scheduleSpotlight.media);
                  const aired = formatCountdown(scheduleSpotlight.airingAt).aired;
                  if (vaultMatch) {
                    return (
                      <>
                        {aired && (
                          <Button type="button" onClick={() => void onIncrement(vaultMatch)}>
                            <Plus className="h-4 w-4" strokeWidth={2.5} />
                            <span>Log episode</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant={aired ? "secondary" : "default"}
                          onClick={() => onOpenDetail(vaultMatch)}
                        >
                          Open in My-Vault
                        </Button>
                      </>
                    );
                  }
                  return (
                    <>
                      <Button
                        type="button"
                        disabled={addingId === scheduleSpotlight.media.anilistId}
                        onClick={() => void handleQuickPlanClick(scheduleSpotlight.media)}
                      >
                        <Plus className="h-4 w-4" strokeWidth={2.5} />
                        <span>Add to Planned</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          setPreviewMedia({
                            media: scheduleSpotlight.media,
                            episodeNote: `Ep. ${scheduleSpotlight.episode} at ${formatAiringClock(scheduleSpotlight.airingAt)}`,
                          })
                        }
                      >
                        Preview
                      </Button>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </section>
      )}

      {trimmedSearch.length < 2 && tab === "recommendations" && recSpotlight && (
        <section
          aria-label="Featured recommendation"
          style={coverVars(recSpotlight.media.accentColor)}
          className="cover-tone relative isolate overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        >
          {(recSpotlight.media.bannerImage || recSpotlight.media.coverImage) && (
            <img
              src={recSpotlight.media.bannerImage || recSpotlight.media.coverImage}
              alt=""
              aria-hidden="true"
              decoding="async"
              className={cn(
                "pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-center",
                recSpotlight.media.bannerImage
                  ? "av-hero-backdrop opacity-75"
                  : "av-hero-backdrop-blur scale-125 opacity-45 blur-xl"
              )}
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background: [
                "linear-gradient(90deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 90%, transparent) 38%, color-mix(in oklab, var(--bg-canvas) 45%, transparent) 78%, var(--bg-canvas) 100%)",
                "linear-gradient(0deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 60%, transparent) 32%, transparent 72%)",
              ].join(", "),
            }}
          />

          <div className="relative mx-auto flex min-h-[290px] max-w-[1360px] flex-col justify-end gap-6 px-4 pb-8 pt-10 sm:min-h-[340px] sm:px-6 lg:px-10 lg:pb-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
              {recSpotlight.media.coverImage && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewMedia({ media: recSpotlight.media, reason: recSpotlight.reason })
                  }
                  className="hidden aspect-[2/3] w-[136px] shrink-0 cursor-pointer overflow-hidden rounded-[14px] bg-[var(--bg-elevated)] shadow-[0_28px_56px_-18px_rgba(0,0,0,0.85)] ring-1 ring-white/15 sm:block"
                >
                  <img
                    src={recSpotlight.media.coverImage}
                    alt={recSpotlight.media.title}
                    className="h-full w-full object-cover"
                  />
                </button>
              )}

              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium">
                  <span className="h-2 w-2 rounded-full bg-[var(--tone)]" aria-hidden="true" />
                  <span className="text-[var(--tone)]">{recSpotlight.reason}</span>
                  <Badge variant="secondary">
                    {CONTENT_TYPES[recSpotlight.media.contentType].label}
                  </Badge>
                  {recSpotlight.media.averageScore ? (
                    <span className="num inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--ink-primary)]">
                      <Star className="h-3 w-3 fill-current text-[var(--st-on_hold)]" />
                      {recSpotlight.media.averageScore}%
                    </span>
                  ) : null}
                </div>

                <h1 className="font-display line-clamp-2 max-w-2xl text-[clamp(1.95rem,4.2vw,3.2rem)] font-semibold leading-[1.01] tracking-[-0.035em] head-balance text-[var(--ink-primary)]">
                  {recSpotlight.media.title}
                </h1>

                {recSpotlight.media.description && (
                  <p className="line-clamp-2 max-w-[64ch] text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {recSpotlight.media.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {(() => {
                    const match = matchVaultEntry(recSpotlight.media);
                    if (match) {
                      return (
                        <Button type="button" onClick={() => onOpenDetail(match)}>
                          Open in My-Vault
                        </Button>
                      );
                    }
                    return (
                      <>
                        <Button
                          type="button"
                          disabled={addingId === recSpotlight.media.anilistId}
                          onClick={() => void handleQuickPlanClick(recSpotlight.media)}
                        >
                          <Plus className="h-4 w-4" strokeWidth={2.5} />
                          <span>Add to Planned</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => onOpenAddWithPrefill(recSpotlight.media)}
                        >
                          Customize
                        </Button>
                      </>
                    );
                  })()}
                  {isReadableFormat(recSpotlight.media.contentType) && (
                    <Button variant="ghost" asChild>
                      <a
                        href={getMangaReadUrl(recSpotlight.media.title)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <BookOpen className="h-4 w-4" />
                        <span>Read</span>
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================= MAIN ANIVAULT WORKSPACE ================= */}
      <div className="mx-auto max-w-[1360px] space-y-7 px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8">
        {/* Workspace Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {tab === "recommendations" && (
              <div
                role="tablist"
                aria-label="Recommendation mode"
                className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
              >
                {(
                  [
                    { id: "for_you", label: "For You", icon: Sparkles },
                    { id: "trending", label: "Trending", icon: Flame },
                    { id: "top_rated", label: "Top rated", icon: TrendingUp },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = recMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRecMode(id)}
                      className={cn(
                        "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors sm:px-3.5",
                        active
                          ? "bg-[var(--action)] text-[var(--action-fg)]"
                          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div
              role="tablist"
              aria-label="Filter by format"
              className="scrollbar-none inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "anime", label: "Anime" },
                  { id: "manga", label: "Manga" },
                  { id: "manhwa", label: "Manhwa" },
                ] as const
              ).map((f) => {
                const active = formatFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFormatFilter(f.id)}
                    className={cn(
                      "h-8 shrink-0 cursor-pointer rounded-full px-3 text-[13px] font-medium transition-colors sm:px-3.5",
                      active
                        ? "bg-[var(--bg-interactive)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {tab === "schedule" && (
              <Button
                type="button"
                variant={myVaultOnly ? "default" : "secondary"}
                size="sm"
                className="rounded-full"
                onClick={() => setMyVaultOnly((prev) => !prev)}
              >
                <Check className={cn("h-3.5 w-3.5", !myVaultOnly && "opacity-55")} />
                <span>My-Vault only</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() =>
                tab === "schedule"
                  ? setScheduleRefreshKey((k) => k + 1)
                  : setRecRefreshKey((k) => k + 1)
              }
              aria-label="Refresh feed"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", (scheduleLoading || recLoading) && "animate-spin")}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>

        {/* ================= SCHEDULE CONTENT ================= */}
        {tab === "schedule" && (
          <div className="space-y-9">
            {/* 7-day strip */}
            <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {weekDays.map((day, idx) => {
                const active = selectedDayIndex === idx;
                const badgeCount = dayCountByIndex[idx] ?? 0;
                return (
                  <button
                    key={day.weekdayId}
                    type="button"
                    onClick={() => setSelectedDayIndex(idx)}
                    className={cn(
                      "flex min-w-[94px] shrink-0 cursor-pointer flex-col items-start gap-0.5 rounded-[var(--r-lg)] border px-3.5 py-2.5 text-left transition-colors",
                      active
                        ? "border-[var(--action)] bg-[var(--action)] text-[var(--action-fg)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-[13px] font-semibold">
                      <span>{day.shortLabel}</span>
                      <span
                        className={cn(
                          "num text-[11.5px]",
                          active ? "opacity-80" : "text-[var(--ink-muted)]"
                        )}
                      >
                        {badgeCount}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "text-[11.5px]",
                        active ? "opacity-75" : "text-[var(--ink-muted)]"
                      )}
                    >
                      {day.dateLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {scheduleError && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[var(--accent-danger)] bg-[var(--bg-surface)] px-4 py-3 text-[13.5px] text-[var(--accent-danger)]">
                <span>{scheduleError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setScheduleRefreshKey((k) => k + 1)}
                >
                  Retry
                </Button>
              </div>
            )}

            {/* Anime Broadcast Timetable */}
            {(formatFilter === "all" || formatFilter === "anime") && (
              <section className="space-y-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
                    Anime broadcast
                    <span className="num ml-2.5 text-[15px] font-medium text-[var(--ink-muted)]">
                      {dayAnimeItems.length}
                    </span>
                  </h2>
                  <span className="text-[12.5px] text-[var(--ink-muted)]">
                    {selectedDay.label} · local time
                  </span>
                </div>

                {scheduleLoading && scheduleItems.length === 0 ? (
                  <div className="flex items-center gap-2.5 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[14px] text-[var(--ink-secondary)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading AniList airing schedule…</span>
                  </div>
                ) : dayAnimeItems.length === 0 ? (
                  <div className="rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-5 py-10 text-center">
                    <p className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
                      {myVaultOnly
                        ? `Nothing from My-Vault airs on ${selectedDay.label}`
                        : `No anime scheduled for ${selectedDay.label}`}
                    </p>
                    <p className="mt-1 text-[13.5px] text-[var(--ink-secondary)]">
                      {myVaultOnly
                        ? "Turn off My-Vault only to view all airing releases."
                        : "Pick another day or refresh the schedule."}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {dayAnimeItems.map((item) => {
                      const vaultMatch = matchVaultEntry(item.media);
                      const countdown = formatCountdown(item.airingAt);
                      const busy = addingId === item.media.anilistId;

                      return (
                        <div
                          key={item.scheduleId}
                          style={coverVars(item.media.accentColor)}
                          className="cover-tone flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-[var(--bg-elevated)] sm:gap-4 sm:px-5"
                        >
                          {/* Time block */}
                          <div className="w-[66px] shrink-0 sm:w-[92px]">
                            <div className="num flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
                              <Clock className="hidden h-3.5 w-3.5 text-[var(--tone)] sm:inline" />
                              <span>{formatAiringClock(item.airingAt)}</span>
                            </div>
                            <div
                              className={cn(
                                "mt-0.5 text-[11.5px] font-medium",
                                countdown.aired
                                  ? "text-[var(--ink-muted)]"
                                  : "text-[var(--tone)]"
                              )}
                            >
                              {countdown.text}
                            </div>
                          </div>

                          {/* Poster & title */}
                          <button
                            type="button"
                            onClick={() =>
                              vaultMatch
                                ? onOpenDetail(vaultMatch)
                                : setPreviewMedia({
                                    media: item.media,
                                    episodeNote: `Episode ${item.episode} at ${formatAiringClock(item.airingAt)}`,
                                  })
                            }
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                          >
                            <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[8px] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                              {item.media.coverImage ? (
                                <img
                                  src={item.media.coverImage}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="font-display flex h-full w-full items-center justify-center text-[15px] font-semibold">
                                  {item.media.title.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[14.5px] font-semibold text-[var(--ink-primary)]">
                                  {item.media.title}
                                </span>
                                {vaultMatch && (
                                  <span className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--bg-interactive)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] sm:inline-flex">
                                    <Check className="h-3 w-3 text-[var(--st-completed)]" />
                                    Saved
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[12.5px] text-[var(--ink-muted)]">
                                Episode {item.episode}
                                {item.media.genre ? ` · ${item.media.genre}` : ""}
                              </div>
                            </div>
                          </button>

                          {/* Action */}
                          <div className="shrink-0">
                            {vaultMatch ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-8 rounded-full px-3"
                                onClick={() =>
                                  countdown.aired
                                    ? void onIncrement(vaultMatch)
                                    : onOpenDetail(vaultMatch)
                                }
                              >
                                {countdown.aired ? (
                                  <>
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Ep. 1</span>
                                  </>
                                ) : (
                                  <span>In vault</span>
                                )}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={busy}
                                className="h-8 rounded-full px-3"
                                onClick={() => void handleQuickPlanClick(item.media)}
                              >
                                {busy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5" />
                                )}
                                <span>Plan</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Manga & Manhwa Section */}
            {formatFilter !== "anime" && (
              <div className="space-y-8">
                <section className="space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
                      Manga &amp; Manhwa releases
                      <span className="num ml-2.5 text-[15px] font-medium text-[var(--ink-muted)]">
                        {scheduledReadingForDay.length}
                      </span>
                    </h2>
                    <span className="text-[12.5px] text-[var(--ink-muted)]">
                      {selectedDay.label} weekly chapter reminders
                    </span>
                  </div>

                  {scheduledReadingForDay.length === 0 ? (
                    <div className="rounded-[var(--r-xl)] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-6 text-[13.5px] text-[var(--ink-secondary)]">
                      No manga or manhwa tagged for {selectedDay.label}. Set a weekly{" "}
                      <strong className="text-[var(--ink-primary)]">Release day</strong> on any
                      ongoing series in My-Vault to track chapter drops here.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      {scheduledReadingForDay.map((entry) => {
                        const meta = CONTENT_TYPES[entry.contentType];
                        return (
                          <div
                            key={entry.id}
                            className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDetail(entry)}
                              className="h-14 w-10 shrink-0 cursor-pointer overflow-hidden rounded-[8px] bg-[var(--bg-interactive)]"
                            >
                              {entry.coverImage ? (
                                <img
                                  src={entry.coverImage}
                                  alt={entry.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="font-display flex h-full w-full items-center justify-center text-[15px] font-semibold">
                                  {entry.title.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenDetail(entry)}
                              className="min-w-0 flex-1 cursor-pointer text-left"
                            >
                              <div className="truncate text-[14.5px] font-semibold text-[var(--ink-primary)] hover:underline">
                                {entry.title}
                              </div>
                              <div className="text-[12.5px] text-[var(--ink-muted)]">
                                {meta.label} · Ch. {entry.currentProgress}
                                {entry.totalProgress ? `/${entry.totalProgress}` : ""}
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <Button variant="ghost" size="sm" className="h-8 rounded-full px-2.5" asChild>
                                <a href={getMangaReadUrl(entry.title)} target="_blank" rel="noreferrer">
                                  <BookOpen className="h-3.5 w-3.5" />
                                  <span>Read</span>
                                </a>
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-8 rounded-full px-2.5"
                                onClick={() => void onIncrement(entry)}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>1</span>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {!myVaultOnly && (
                  <section className="space-y-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
                        Actively serializing
                      </h2>
                      <span className="text-[12.5px] text-[var(--ink-muted)]">
                        Live ongoing Manga &amp; Manhwa
                      </span>
                    </div>

                    {readingFeedLoading && ongoingReading.length === 0 ? (
                      <div className="flex items-center gap-2.5 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-[14px] text-[var(--ink-secondary)]">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Loading ongoing releases…</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5">
                        {ongoingReading.map((m) => renderPosterCard(m))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= RECOMMENDATIONS CONTENT ================= */}
        {tab === "recommendations" && (
          <div className="space-y-7">
            <div className="scrollbar-none -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
              {GENRE_OPTIONS.map((genre) => {
                const active = recGenre === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setRecGenre(genre)}
                    className={cn(
                      "h-7.5 shrink-0 cursor-pointer rounded-full border px-3 text-[12px] font-medium transition-colors",
                      active
                        ? "border-[var(--border-strong)] bg-[var(--bg-interactive)] text-[var(--ink-primary)]"
                        : "border-transparent bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    {genre === "all" ? "All genres" : genre}
                  </button>
                );
              })}
            </div>

            {recError && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[var(--accent-danger)] bg-[var(--bg-surface)] px-4 py-3 text-[13.5px] text-[var(--accent-danger)]">
                <span>{recError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setRecRefreshKey((k) => k + 1)}
                >
                  Retry
                </Button>
              </div>
            )}

            {recLoading ? (
              <div className="flex items-center gap-2.5 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[14px] text-[var(--ink-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Curating recommendations from AniList…</span>
              </div>
            ) : (
              <div className="space-y-10">
                {remainingVaultRecs.length > 0 && (
                  <section className="space-y-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
                        Paired with your vault
                      </h2>
                      <span className="num text-[13px] text-[var(--ink-muted)]">
                        {remainingVaultRecs.length} picks
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {remainingVaultRecs.map((item) =>
                        renderPosterCard(item.media, {
                          subtitle: item.basedOnTitle
                            ? `Like ${item.basedOnTitle}`
                            : undefined,
                        })
                      )}
                    </div>
                  </section>
                )}

                <section className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
                      {recMode === "for_you"
                        ? recGenre !== "all"
                          ? `Top ${recGenre}`
                          : topGenres.length > 0
                            ? `More in ${topGenres[0]}`
                            : "Acclaimed picks"
                        : recMode === "trending"
                          ? "Trending now"
                          : "Highest rated"}
                    </h2>
                    {recMode === "for_you" && topGenres.length > 1 && recGenre === "all" && (
                      <span className="text-[12.5px] text-[var(--ink-muted)]">
                        Favorite genres: {topGenres.join(", ")}
                      </span>
                    )}
                  </div>

                  {remainingDiscover.length === 0 ? (
                    <div className="rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-5 py-12 text-center">
                      <Compass className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
                      <p className="font-display mt-2 text-[17px] font-semibold">
                        No matching picks found
                      </p>
                      <p className="mt-1 text-[13.5px] text-[var(--ink-secondary)]">
                        Try switching formats or selecting another genre.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {remainingDiscover.map((m) =>
                        renderPosterCard(m, {
                          subtitle:
                            recMode === "for_you" && topGenres.length > 0 && recGenre === "all"
                              ? `${topGenres[0]} pick`
                              : undefined,
                        })
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Media Preview Modal */}
      <Dialog
        open={Boolean(previewMedia)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPreviewMedia(null);
        }}
      >
        <DialogContent className="max-w-xl">
          {previewMedia && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-4">
                  <div className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-[var(--r-md)] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                    {previewMedia.media.coverImage ? (
                      <img
                        src={previewMedia.media.coverImage}
                        alt={previewMedia.media.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="font-display flex h-full w-full items-center justify-center text-[22px] font-semibold">
                        {previewMedia.media.title.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">
                        {CONTENT_TYPES[previewMedia.media.contentType].label}
                      </Badge>
                      <Badge variant="outline">
                        {getReleaseLabel(
                          previewMedia.media.releaseStatus,
                          previewMedia.media.contentType
                        )}
                      </Badge>
                      {previewMedia.media.averageScore ? (
                        <Badge>★ {previewMedia.media.averageScore}%</Badge>
                      ) : null}
                    </div>
                    <DialogTitle className="leading-snug">{previewMedia.media.title}</DialogTitle>
                    {previewMedia.media.altTitle &&
                      previewMedia.media.altTitle !== previewMedia.media.title && (
                        <DialogDescription className="truncate">
                          {previewMedia.media.altTitle}
                        </DialogDescription>
                      )}
                    {(previewMedia.episodeNote || previewMedia.reason) && (
                      <p className="text-[12.5px] font-medium text-[var(--accent-default)]">
                        {previewMedia.episodeNote || previewMedia.reason}
                      </p>
                    )}
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-3 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                <div className="flex flex-wrap gap-1.5">
                  {previewMedia.media.totalProgress && (
                    <Badge variant="outline">
                      {previewMedia.media.totalProgress}{" "}
                      {CONTENT_TYPES[previewMedia.media.contentType].unitFull}
                    </Badge>
                  )}
                  {previewMedia.media.seasonYear && (
                    <Badge variant="outline">{previewMedia.media.seasonYear}</Badge>
                  )}
                  {previewMedia.media.genre?.split(",").map((g) => (
                    <Badge key={g.trim()}>{g.trim()}</Badge>
                  ))}
                </div>

                <p className="max-h-52 overflow-y-auto whitespace-pre-line pr-1 text-[13.5px] text-[var(--ink-secondary)]">
                  {previewMedia.media.description || "No synopsis provided on AniList."}
                </p>
              </div>

              <DialogFooter className="flex-wrap justify-between gap-2">
                <div className="flex items-center gap-2">
                  {isReadableFormat(previewMedia.media.contentType) && (
                    <Button variant="secondary" asChild>
                      <a
                        href={getMangaReadUrl(previewMedia.media.title)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <BookOpen className="h-4 w-4" />
                        <span>Read</span>
                      </a>
                    </Button>
                  )}
                  <Button variant="ghost" asChild>
                    <a href={previewMedia.media.anilistUrl} target="_blank" rel="noreferrer">
                      <span>AniList</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  {previewVaultMatch ? (
                    <Button
                      type="button"
                      onClick={() => {
                        const match = previewVaultMatch;
                        setPreviewMedia(null);
                        onOpenDetail(match);
                      }}
                    >
                      Open in My-Vault
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          const m = previewMedia.media;
                          setPreviewMedia(null);
                          onOpenAddWithPrefill(m);
                        }}
                      >
                        Customize
                      </Button>
                      <Button
                        type="button"
                        disabled={addingId === previewMedia.media.anilistId}
                        onClick={async () => {
                          const m = previewMedia.media;
                          await handleQuickPlanClick(m);
                          setPreviewMedia(null);
                        }}
                      >
                        <Plus className="h-4 w-4" />
                        <span>Add to Planned</span>
                      </Button>
                    </>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

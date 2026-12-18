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
import {
  fetchLiveChapterDrops,
  getImmediateReadTarget,
  inferWeeklyReleaseInfo,
  resolveMangaReadTarget,
  type ChapterDropItem,
  type ResolvedReadTarget,
  type WeeklyReleaseInfo,
} from "@/lib/readers";
import { cn } from "@/lib/utils";
import {
  CONTENT_TYPES,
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

function ScheduleCoverThumb({
  title,
  coverImage,
}: {
  title: string;
  coverImage?: string;
}) {
  const [broken, setBroken] = useState(false);

  return (
    <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[var(--r-sm)] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
      {coverImage && !broken ? (
        <img
          src={coverImage}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="font-display flex h-full w-full items-center justify-center text-[15px] font-semibold">
          {title.slice(0, 1).toUpperCase()}
        </div>
      )}
    </div>
  );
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
  const [liveDrops, setLiveDrops] = useState<ChapterDropItem[]>([]);
  const [liveDropsLoading, setLiveDropsLoading] = useState(false);
  const [inferredDays, setInferredDays] = useState<Record<string, Weekday | null>>({});
  const [inferredOngoing, setInferredOngoing] = useState<Record<number, WeeklyReleaseInfo | null>>({});
  const [dropsExpanded, setDropsExpanded] = useState(false);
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
  const [addingId, setAddingId] = useState<string | number | null>(null);
  const [previewMedia, setPreviewMedia] = useState<{
    media: AniListDiscoveryMedia;
    reason?: string;
    episodeNote?: string;
  } | null>(null);
  const [readTargets, setReadTargets] = useState<Record<string, ResolvedReadTarget>>({});
  const [showAllScheduleMobile, setShowAllScheduleMobile] = useState(false);

  useEffect(() => {
    setShowAllScheduleMobile(false);
  }, [selectedDayIndex]);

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

  // Fetch live MangaDex English chapter releases
  useEffect(() => {
    if (tab !== "schedule" || formatFilter === "anime") return;
    let cancelled = false;
    setLiveDropsLoading(true);

    void fetchLiveChapterDrops(scheduleRefreshKey > 0)
      .then((drops) => {
        if (!cancelled) setLiveDrops(drops);
      })
      .finally(() => {
        if (!cancelled) setLiveDropsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, formatFilter, scheduleRefreshKey]);

  // Infer missing weekly release days for My-Vault manga/manhwa + ongoing AniList series
  useEffect(() => {
    if (tab !== "schedule" || formatFilter === "anime") return;
    let cancelled = false;

    const untrackedReadable = entries
      .filter(
        (e) =>
          isReadableFormat(e.contentType) &&
          e.personalStatus !== "completed" &&
          e.personalStatus !== "dropped" &&
          !e.releaseDay &&
          !(e.id in inferredDays)
      )
      .slice(0, 12);

    const unmatchedOngoing = ongoingReading
      .filter((m) => !(m.anilistId in inferredOngoing))
      .slice(0, 8);

    const runBatches = async () => {
      for (const e of untrackedReadable) {
        if (cancelled) return;
        const info = await inferWeeklyReleaseInfo(e.title, e.altTitle, e.contentType);
        if (cancelled) return;
        setInferredDays((prev) => ({ ...prev, [e.id]: info?.weekday ?? null }));
        await new Promise((r) => window.setTimeout(r, 260));
      }

      for (const m of unmatchedOngoing) {
        if (cancelled) return;
        const info = await inferWeeklyReleaseInfo(m.title, m.altTitle, m.contentType);
        if (cancelled) return;
        setInferredOngoing((prev) => ({ ...prev, [m.anilistId]: info }));
        await new Promise((r) => window.setTimeout(r, 260));
      }
    };

    if (untrackedReadable.length > 0 || unmatchedOngoing.length > 0) {
      void runBatches();
    }

    return () => {
      cancelled = true;
    };
  }, [tab, formatFilter, entries, ongoingReading]);

  useEffect(() => {
    setDropsExpanded(false);
  }, [selectedDayIndex, formatFilter, myVaultOnly]);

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

  const getScheduledVaultReadingForDay = (day: DaySlot) => {
    if (formatFilter === "anime") return [];
    return entries.filter(
      (e) =>
        isReadableFormat(e.contentType) &&
        (formatFilter === "all" || e.contentType === formatFilter) &&
        e.personalStatus !== "completed" &&
        e.personalStatus !== "dropped" &&
        (e.releaseDay ?? inferredDays[e.id]) === day.weekdayId
    );
  };

  const getFilteredLiveDrops = (day: DaySlot): ChapterDropItem[] => {
    if (formatFilter === "anime") return [];
    const scheduledIds = new Set(
      getScheduledVaultReadingForDay(day).map((e) => e.title.trim().toLowerCase())
    );

    return liveDrops.filter((drop) => {
      if (formatFilter !== "all" && drop.contentType !== formatFilter) return false;
      if (scheduledIds.has(drop.title.trim().toLowerCase())) return false;
      const matchedEntry =
        (drop.anilistId ? byAniListId.get(drop.anilistId) : undefined) ||
        entries.find((e) => e.title.trim().toLowerCase() === drop.title.trim().toLowerCase());
      if (myVaultOnly && !matchedEntry) return false;
      if (day.isToday) {
        return true;
      }
      return drop.weekdayId === day.weekdayId;
    });
  };

  const getScheduledOngoingForDay = (day: DaySlot): AniListDiscoveryMedia[] => {
    if (formatFilter === "anime" || myVaultOnly) return [];
    const takenTitles = new Set<string>([
      ...getScheduledVaultReadingForDay(day).map((e) => e.title.trim().toLowerCase()),
      ...getFilteredLiveDrops(day).map((d) => d.title.trim().toLowerCase()),
    ]);
    const liveIds = new Set(
      getFilteredLiveDrops(day)
        .map((d) => d.anilistId)
        .filter((id): id is number => typeof id === "number")
    );

    return ongoingReading.filter((m) => {
      if (formatFilter !== "all" && m.contentType !== formatFilter) return false;
      const info = inferredOngoing[m.anilistId];
      if (!info || info.weekday !== day.weekdayId) return false;
      if (liveIds.has(m.anilistId)) return false;
      if (takenTitles.has(m.title.trim().toLowerCase())) return false;
      return true;
    });
  };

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
        getScheduledVaultReadingForDay(day).length +
        getScheduledOngoingForDay(day).length +
        getFilteredLiveDrops(day).slice(0, 6).length;
      return animeCount + readingCount;
    });
  }, [weekDays, scheduleItems, entries, formatFilter, myVaultOnly, byAniListId, inferredDays, inferredOngoing, liveDrops, ongoingReading]);

  const scheduledReadingForDay = useMemo(
    () => getScheduledVaultReadingForDay(selectedDay),
    [entries, formatFilter, selectedDay, inferredDays]
  );

  const scheduledOngoingForDay = useMemo(
    () => getScheduledOngoingForDay(selectedDay),
    [ongoingReading, inferredOngoing, selectedDay, formatFilter, myVaultOnly, liveDrops, entries, byAniListId, inferredDays]
  );

  const liveDropsForDay = useMemo(
    () => getFilteredLiveDrops(selectedDay).slice(0, 6),
    [selectedDay, formatFilter, myVaultOnly, liveDrops, entries, byAniListId, inferredDays]
  );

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

  const handleQuickPlanClick = async (media: AniListSuggestion, lockKey?: string | number) => {
    setAddingId(lockKey ?? media.anilistId);
    try {
      await onQuickPlan(media);
    } finally {
      setAddingId(null);
    }
  };

  useEffect(() => {
    const m = previewMedia?.media;
    if (!m || !isReadableFormat(m.contentType)) return;
    const vaultMatch = byAniListId.get(m.anilistId);
    const key = `media-${m.anilistId}`;
    let cancelled = false;
    void resolveMangaReadTarget({
      title: m.title,
      altTitle: m.altTitle,
      contentType: m.contentType,
      anilistId: m.anilistId,
      targetChapter: vaultMatch ? vaultMatch.currentProgress + 1 : 1,
      readUrl: vaultMatch?.readUrl,
    }).then((res) => {
      if (!cancelled) {
        setReadTargets((prev) => ({ ...prev, [key]: res.primary }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [previewMedia, byAniListId]);

  useEffect(() => {
    if (tab !== "recommendations" || !recSpotlight || !isReadableFormat(recSpotlight.media.contentType)) {
      return;
    }
    const m = recSpotlight.media;
    const vaultMatch = byAniListId.get(m.anilistId);
    const key = `media-${m.anilistId}`;
    let cancelled = false;
    void resolveMangaReadTarget({
      title: m.title,
      altTitle: m.altTitle,
      contentType: m.contentType,
      anilistId: m.anilistId,
      targetChapter: vaultMatch ? vaultMatch.currentProgress + 1 : 1,
      readUrl: vaultMatch?.readUrl,
    }).then((res) => {
      if (!cancelled) {
        setReadTargets((prev) => ({ ...prev, [key]: res.primary }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tab, recSpotlight, byAniListId]);

  useEffect(() => {
    if (tab !== "schedule" || scheduledReadingForDay.length === 0) return;
    let cancelled = false;
    for (const entry of scheduledReadingForDay.slice(0, 6)) {
      const key = `entry-${entry.id}-${entry.currentProgress + 1}`;
      void resolveMangaReadTarget({
        title: entry.title,
        altTitle: entry.altTitle,
        contentType: entry.contentType,
        anilistId: entry.anilistId,
        targetChapter: entry.currentProgress + 1,
        readUrl: entry.readUrl,
      }).then((res) => {
        if (!cancelled) {
          setReadTargets((prev) => ({ ...prev, [key]: res.primary }));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [tab, scheduledReadingForDay]);

  const renderPosterCard = (
    media: AniListDiscoveryMedia,
    options?: { subtitle?: string; indexLabel?: string }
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
        <div className="av-tactile-card relative aspect-[2/3] overflow-hidden rounded-[var(--r-lg)] transition-[border-color,transform] duration-200 group-hover:border-[var(--border-strong)]">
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
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
            />
          </button>

          {options?.indexLabel && !vaultMatch && (
            <span className="num pointer-events-none absolute left-1.5 top-1.5 rounded-[var(--r-sm)] bg-[rgba(17,17,16,0.84)] px-1 py-0.5 text-[10px] font-semibold tracking-wider text-[#EAE5DC] ring-1 ring-white/10 sm:left-2 sm:top-2 sm:px-1.5 sm:text-[10.5px]">
              {options.indexLabel}
            </span>
          )}

          {media.averageScore ? (
            <span className="num pointer-events-none absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-[var(--r-sm)] bg-[rgba(17,17,16,0.84)] px-1 py-0.5 text-[10px] font-semibold text-[#EAE5DC] ring-1 ring-white/10 sm:bottom-2 sm:left-2 sm:px-1.5 sm:text-[11px]">
              <Star className="h-2.5 w-2.5 fill-current text-[var(--st-on_hold)] sm:h-3 sm:w-3" />
              {media.averageScore}%
            </span>
          ) : null}

          {vaultMatch ? (
            <button
              type="button"
              onClick={() => onOpenDetail(vaultMatch)}
              aria-label={`Open ${media.title} in My-Vault`}
              className="absolute right-1.5 top-1.5 inline-flex h-5.5 cursor-pointer items-center gap-1 rounded-[var(--r-sm)] bg-[rgba(17,17,16,0.86)] px-1.5 text-[10px] font-medium text-[#EAE5DC] ring-1 ring-white/15 transition-colors hover:bg-black sm:right-2 sm:top-2 sm:h-6.5 sm:px-2 sm:text-[11px]"
            >
              <Check className="h-2.5 w-2.5 text-[var(--st-completed)] sm:h-3 sm:w-3" />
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
              className="absolute bottom-1.5 right-1.5 inline-flex h-6.5 cursor-pointer items-center gap-1 rounded-[var(--r-sm)] bg-[var(--action)] px-1.5 text-[10.5px] font-semibold text-[var(--action-fg)] opacity-0 shadow-[var(--shadow-primary)] transition-opacity duration-150 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 sm:bottom-2 sm:right-2 sm:h-7.5 sm:px-2.5 sm:text-[11.5px]"
            >
              {busy ? (
                <Loader2 className="h-3 w-3 animate-spin sm:h-3.5 sm:w-3.5" />
              ) : (
                <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} />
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
            <h3 className="truncate text-[12.5px] font-semibold leading-snug text-[var(--ink-primary)] group-hover:underline sm:text-[14px]">
              {media.title}
            </h3>
          </button>

          <p className="truncate text-[11px] text-[var(--ink-muted)] sm:text-[12px]">
            {meta.label}
            {media.totalProgress ? ` (${media.totalProgress} ${meta.unitLabel})` : ""}
            {media.seasonYear ? ` · ${media.seasonYear}` : ""}
          </p>

          {options?.subtitle && (
            <p className="truncate text-[11px] font-medium text-[var(--tone)] sm:text-[12px]">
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
    <div className="space-y-8 pb-6">
      {/* Live Search Results Mode inside AniVault */}
      {trimmedSearch.length >= 2 && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <span className="font-editorial text-[15px] italic text-[var(--ink-secondary)]">
                00 / AniList Search
              </span>
              <h1 className="font-display mt-0.5 text-[clamp(1.6rem,3vw,2.35rem)] font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
                Matches for &ldquo;{trimmedSearch}&rdquo;
              </h1>
            </div>
            <Button variant="secondary" size="sm" onClick={onClearSearch}>
              Clear search
            </Button>
          </div>

          {searchLoading ? (
            <div className="av-tactile-card flex items-center gap-2.5 rounded-[var(--r-lg)] p-6 text-[14px] text-[var(--ink-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Searching AniList…</span>
            </div>
          ) : searchError ? (
            <div className="rounded-[var(--r-lg)] border border-[var(--accent-danger)] bg-[var(--bg-surface)] p-4 text-[13.5px] text-[var(--accent-danger)]">
              {searchError}
            </div>
          ) : searchResults.length === 0 ? (
            <div className="av-recessed rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
              <Search className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
              <p className="font-display mt-2 text-[18px] font-semibold">No AniList matches</p>
              <p className="mt-1 text-[13.5px] text-[var(--ink-secondary)]">
                Try another title or clear the format filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-x-2.5 gap-y-5 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 md:grid-cols-4 xl:grid-cols-5">
              {searchResults.map((s, idx) =>
                renderPosterCard(
                  {
                    ...s,
                    averageScore: null,
                  },
                  { indexLabel: String(idx + 1).padStart(2, "0") }
                )
              )}
            </div>
          )}
        </section>
      )}

      {/* ================= MAIN ANIVAULT WORKSPACE ================= */}
      {trimmedSearch.length < 2 && (
        <div className="space-y-8">
          {/* Editorial View Header & Filter Controls */}
          <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="space-y-1">
              <span className="font-editorial block text-[15px] italic text-[var(--ink-secondary)]">
                {tab === "schedule" ? "01 / Broadcast Index" : "02 / Curated Discoveries"}
              </span>
              <h1 className="font-display text-[clamp(1.85rem,3.4vw,2.65rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[var(--ink-primary)]">
                {tab === "schedule" ? "Weekly Schedule" : "Recommendations"}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "recommendations" && (
                <div
                  role="tablist"
                  aria-label="Recommendation mode"
                  className="av-recessed scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[var(--r-lg)] p-1"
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
                          "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--r-sm)] px-3 text-[12.5px] font-medium transition-all",
                          active
                            ? "bg-[var(--action)] text-[var(--action-fg)] shadow-[var(--shadow-primary)]"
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
                className="av-recessed scrollbar-none inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[var(--r-lg)] p-1"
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
                        "h-8 shrink-0 cursor-pointer rounded-[var(--r-sm)] px-3 text-[12.5px] font-medium transition-all",
                        active
                          ? "av-keycap text-[var(--ink-primary)]"
                          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      )}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {tab === "schedule" && (
                <Button
                  type="button"
                  variant={myVaultOnly ? "default" : "secondary"}
                  size="sm"
                  onClick={() => setMyVaultOnly((prev) => !prev)}
                >
                  <Check className={cn("h-3.5 w-3.5", !myVaultOnly && "opacity-55")} />
                  <span>My-Vault only</span>
                </Button>
              )}

              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() =>
                  tab === "schedule"
                    ? setScheduleRefreshKey((k) => k + 1)
                    : setRecRefreshKey((k) => k + 1)
                }
                aria-label="Refresh feed"
                className="h-9 w-9"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", (scheduleLoading || recLoading) && "animate-spin")}
                />
              </Button>
            </div>
          </div>

          {/* ================= SCHEDULE CONTENT ================= */}
          {tab === "schedule" && (
            <div className="space-y-8">
              {/* 7-day calendar strip */}
              <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:grid md:grid-cols-7 md:overflow-visible md:px-0">
                {weekDays.map((day, idx) => {
                  const active = selectedDayIndex === idx;
                  const badgeCount = dayCountByIndex[idx] ?? 0;
                  return (
                    <button
                      key={day.weekdayId}
                      type="button"
                      onClick={() => setSelectedDayIndex(idx)}
                      className={cn(
                        "flex min-w-[84px] shrink-0 cursor-pointer flex-col items-start gap-0.5 rounded-[var(--r-md)] border px-2.5 py-2 text-left transition-all md:min-w-0 xl:px-3 xl:py-2.5",
                        active
                          ? "border-[var(--action)] bg-[var(--action)] text-[var(--action-fg)] shadow-[var(--shadow-primary)]"
                          : "av-tactile-card text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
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

              {/* Split Timetable + Spotlight / Manga Drops Column */}
              <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_300px] 2xl:grid-cols-[minmax(0,1.45fr)_340px]">
                {/* Left Primary Column: Anime Broadcast Timetable */}
                {formatFilter === "all" || formatFilter === "anime" ? (
                  <section className="space-y-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-[21px] font-semibold text-[var(--ink-primary)]">
                        Anime broadcast
                        <span className="num ml-2 text-[14px] font-medium text-[var(--ink-muted)]">
                          {dayAnimeItems.length}
                        </span>
                      </h2>
                      <span className="text-[12px] text-[var(--ink-muted)]">
                        {selectedDay.label} · local time
                      </span>
                    </div>

                    {scheduleLoading && scheduleItems.length === 0 ? (
                      <div className="av-tactile-card flex items-center gap-2.5 rounded-[var(--r-xl)] p-6 text-[14px] text-[var(--ink-secondary)]">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Loading AniList airing schedule…</span>
                      </div>
                    ) : dayAnimeItems.length === 0 ? (
                      <div className="av-recessed rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-5 py-10 text-center">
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
                      <div className="av-tactile-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)]">
                        {dayAnimeItems.map((item, idx) => {
                          const vaultMatch = matchVaultEntry(item.media);
                          const countdown = formatCountdown(item.airingAt);
                          const busy = addingId === item.media.anilistId;
                          const hiddenOnMobile = !showAllScheduleMobile && idx >= 5;

                          return (
                            <div
                              key={item.scheduleId}
                              style={coverVars(item.media.accentColor)}
                              className={cn(
                                "cover-tone flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-elevated)] sm:gap-4 sm:px-5 sm:py-3",
                                hiddenOnMobile && "hidden sm:flex"
                              )}
                            >
                              <div className="hidden w-[88px] shrink-0 sm:block">
                                <div className="num flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
                                  <Clock className="h-3.5 w-3.5 text-[var(--tone)]" />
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
                                <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[var(--r-sm)] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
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
                                  <div className="num flex items-center gap-1.5 text-[11.5px] font-semibold sm:hidden">
                                    <span className="text-[var(--ink-primary)]">
                                      {formatAiringClock(item.airingAt)}
                                    </span>
                                    <span
                                      className={cn(
                                        countdown.aired
                                          ? "text-[var(--ink-muted)]"
                                          : "text-[var(--tone)]"
                                      )}
                                    >
                                      · {countdown.text}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-[14px] font-semibold text-[var(--ink-primary)] sm:text-[14.5px]">
                                      {item.media.title}
                                    </span>
                                    {vaultMatch && (
                                      <span className="hidden shrink-0 items-center gap-1 rounded-[var(--r-sm)] bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] sm:inline-flex">
                                        <Check className="h-3 w-3 text-[var(--st-completed)]" />
                                        Saved
                                      </span>
                                    )}
                                  </div>
                                  <div className="truncate text-[12px] text-[var(--ink-muted)] sm:text-[12.5px]">
                                    Episode {item.episode}
                                    {item.media.genre ? ` · ${item.media.genre}` : ""}
                                  </div>
                                </div>
                              </button>

                              <div className="shrink-0">
                                {vaultMatch ? (
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="h-8 px-3"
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
                                    className="h-8 px-3"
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

                        {dayAnimeItems.length > 5 && (
                          <button
                            type="button"
                            onClick={() => setShowAllScheduleMobile((prev) => !prev)}
                            className="flex w-full cursor-pointer items-center justify-center py-2.5 text-[12.5px] font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] sm:hidden"
                          >
                            {showAllScheduleMobile
                              ? "Show fewer broadcasts"
                              : `Show all ${dayAnimeItems.length} airing (${dayAnimeItems.length - 5} more)`}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                ) : (
                  <div className="av-tactile-card rounded-[var(--r-xl)] p-5 text-[13.5px] text-[var(--ink-secondary)]">
                    Showing reading chapter schedule and live ongoing series only. Switch format back to{" "}
                    <button
                      type="button"
                      onClick={() => setFormatFilter("all")}
                      className="cursor-pointer font-semibold text-[var(--ink-primary)] underline"
                    >
                      All
                    </button>{" "}
                    for anime broadcasts.
                  </div>
                )}

                {/* Right Rail Column: Highlighted Airing Feature + Manga/Manhwa Drops */}
                <aside className="space-y-6">
                  {scheduleSpotlight && (
                    <div
                      style={coverVars(scheduleSpotlight.media.accentColor)}
                      className="cover-tone av-tactile-card overflow-hidden rounded-[var(--r-xl)]"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                        <span className="font-editorial text-[14.5px] italic text-[var(--ink-primary)]">
                          Next Spotlight
                        </span>
                        <span className="num text-[12px] font-semibold text-[var(--tone)]">
                          Ep. {scheduleSpotlight.episode} {formatCountdown(scheduleSpotlight.airingAt).text}
                        </span>
                      </div>

                      <div className="space-y-3 p-3.5 sm:space-y-4 sm:p-4">
                        <div className="flex gap-3 sm:gap-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMedia({
                                media: scheduleSpotlight.media,
                                episodeNote: `Ep. ${scheduleSpotlight.episode} at ${formatAiringClock(scheduleSpotlight.airingAt)}`,
                              })
                            }
                            className="av-tactile-card aspect-[2/3] w-16 shrink-0 cursor-pointer overflow-hidden rounded-[var(--r-md)] sm:w-20"
                          >
                            {scheduleSpotlight.media.coverImage ? (
                              <img
                                src={scheduleSpotlight.media.coverImage}
                                alt={scheduleSpotlight.media.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="font-display flex h-full w-full items-center justify-center text-[18px] font-semibold">
                                {scheduleSpotlight.media.title.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="font-display line-clamp-2 text-[15.5px] font-semibold leading-snug text-[var(--ink-primary)] sm:text-[17px]">
                              {scheduleSpotlight.media.title}
                            </h3>
                            <p className="num text-[11.5px] text-[var(--ink-muted)] sm:text-[12px]">
                              {formatAiringClock(scheduleSpotlight.airingAt)}
                            </p>
                            {scheduleSpotlight.media.description && (
                              <p className="line-clamp-2 text-[12px] leading-relaxed text-[var(--ink-secondary)] sm:line-clamp-3 sm:text-[12.5px]">
                                {scheduleSpotlight.media.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {(() => {
                            const vaultMatch = matchVaultEntry(scheduleSpotlight.media);
                            const aired = formatCountdown(scheduleSpotlight.airingAt).aired;
                            if (vaultMatch) {
                              return (
                                <>
                                  {aired && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      onClick={() => void onIncrement(vaultMatch)}
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      <span>Log episode</span>
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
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
                                  size="sm"
                                  disabled={addingId === scheduleSpotlight.media.anilistId}
                                  onClick={() => void handleQuickPlanClick(scheduleSpotlight.media)}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Add to Planned</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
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
                  )}

                  {formatFilter !== "anime" && (() => {
                    const totalDropsCount =
                      scheduledReadingForDay.length +
                      scheduledOngoingForDay.length +
                      liveDropsForDay.length;
                    const visibleOngoing = dropsExpanded
                      ? scheduledOngoingForDay
                      : scheduledOngoingForDay.slice(0, Math.max(0, 6 - scheduledReadingForDay.length));
                    const remainingLiveSlots = Math.max(
                      0,
                      6 - scheduledReadingForDay.length - visibleOngoing.length
                    );
                    const visibleLiveDrops = dropsExpanded
                      ? liveDropsForDay
                      : liveDropsForDay.slice(0, remainingLiveSlots);
                    const hiddenCount =
                      totalDropsCount -
                      (scheduledReadingForDay.length + visibleOngoing.length + visibleLiveDrops.length);

                    return (
                    <section className="space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-[19px] font-semibold text-[var(--ink-primary)]">
                          Chapter drops
                        </h2>
                        <span className="num text-[12px] text-[var(--ink-muted)]">
                          {selectedDay.shortLabel} · {totalDropsCount}
                        </span>
                      </div>

                      {liveDropsLoading && totalDropsCount === 0 ? (
                        <div className="av-tactile-card flex items-center gap-2.5 rounded-[var(--r-xl)] px-4 py-4 text-[13px] text-[var(--ink-secondary)]">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Fetching live MangaDex chapter releases…</span>
                        </div>
                      ) : totalDropsCount === 0 ? (
                        <div className="av-recessed rounded-[var(--r-xl)] border border-dashed border-[var(--border-subtle)] px-4 py-5 text-[13px] text-[var(--ink-secondary)]">
                          No manga or manhwa releases found for {selectedDay.label}. Set a weekly{" "}
                          <strong className="text-[var(--ink-primary)]">Release day</strong> in My-Vault or check Today for live drops.
                        </div>
                      ) : (
                        <div className="av-tactile-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)]">
                          {scheduledReadingForDay.map((entry) => {
                            const meta = CONTENT_TYPES[entry.contentType];
                            const isInferred = !entry.releaseDay && Boolean(inferredDays[entry.id]);
                            return (
                              <div
                                key={entry.id}
                                style={coverVars(entry.accentColor)}
                                className="cover-tone flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-elevated)]"
                              >
                                <button
                                  type="button"
                                  onClick={() => onOpenDetail(entry)}
                                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                                >
                                  <ScheduleCoverThumb title={entry.title} coverImage={entry.coverImage} />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)] hover:underline">
                                      {entry.title}
                                    </div>
                                    <div className="truncate text-[12px] text-[var(--ink-muted)]">
                                      {meta.label} · Ch. {entry.currentProgress}
                                      {entry.totalProgress ? `/${entry.totalProgress}` : ""}
                                      {isInferred ? " · Est." : ""}
                                    </div>
                                  </div>
                                </button>
                                <div className="shrink-0">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="h-8 px-3"
                                    onClick={() => void onIncrement(entry)}
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Ch. 1</span>
                                  </Button>
                                </div>
                              </div>
                            );
                          })}

                          {visibleOngoing.map((m) => {
                            const meta = CONTENT_TYPES[m.contentType];
                            const info = inferredOngoing[m.anilistId];
                            const vaultMatch = matchVaultEntry(m);
                            const busy = addingId === m.anilistId;
                            return (
                              <div
                                key={`ongoing-${m.anilistId}`}
                                style={coverVars(m.accentColor)}
                                className="cover-tone flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-elevated)]"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    vaultMatch
                                      ? onOpenDetail(vaultMatch)
                                      : setPreviewMedia({
                                          media: m,
                                          episodeNote: info?.latestChapter
                                            ? `${info.latestChapter} · Weekly est.`
                                            : "Weekly serializing",
                                        })
                                  }
                                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                                >
                                  <ScheduleCoverThumb title={m.title} coverImage={m.coverImage} />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)] hover:underline">
                                      {m.title}
                                    </div>
                                    <div className="truncate text-[12px] text-[var(--ink-muted)]">
                                      {meta.label}
                                      {info?.latestChapter ? ` · ${info.latestChapter}` : ""} · Weekly est.
                                    </div>
                                  </div>
                                </button>
                                <div className="shrink-0">
                                  {vaultMatch ? (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      className="h-8 px-3"
                                      onClick={() => void onIncrement(vaultMatch)}
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      <span>Ch. 1</span>
                                    </Button>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      disabled={busy}
                                      className="h-8 px-3"
                                      onClick={() => void handleQuickPlanClick(m)}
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

                          {visibleLiveDrops.map((drop) => {
                            const meta = CONTENT_TYPES[drop.contentType];
                            const vaultMatch =
                              (drop.anilistId ? byAniListId.get(drop.anilistId) : undefined) ||
                              entries.find(
                                (e) => e.title.trim().toLowerCase() === drop.title.trim().toLowerCase()
                              );
                            const ongoingMatch = ongoingReading.find(
                              (m) =>
                                (drop.anilistId && m.anilistId === drop.anilistId) ||
                                m.title.trim().toLowerCase() === drop.title.trim().toLowerCase()
                            );
                            const resolvedCover =
                              vaultMatch?.coverImage || ongoingMatch?.coverImage || drop.coverImage;
                            const resolvedAccent =
                              vaultMatch?.accentColor || ongoingMatch?.accentColor;
                            const rel = formatCountdown(drop.publishedAtUnix).text;
                            const busy = addingId === drop.chapterId;
                            const planMedia: AniListSuggestion = ongoingMatch ?? {
                              anilistId: drop.anilistId || 0,
                              title: drop.title,
                              contentType: drop.contentType,
                              releaseStatus: "ongoing",
                              totalProgress: null,
                              coverImage: resolvedCover || "",
                              anilistUrl: drop.anilistId
                                ? `https://anilist.co/manga/${drop.anilistId}`
                                : `https://mangadex.org/title/${drop.mangaId}`,
                            };
                            return (
                              <div
                                key={drop.chapterId}
                                style={coverVars(resolvedAccent)}
                                className="cover-tone flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-elevated)]"
                              >
                                {vaultMatch ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenDetail(vaultMatch)}
                                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                                  >
                                    <ScheduleCoverThumb title={drop.title} coverImage={resolvedCover} />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)] hover:underline">
                                        {drop.title}
                                      </div>
                                      <div className="truncate text-[12px] text-[var(--ink-muted)]">
                                        {meta.label} · {drop.chapterLabel} · {rel}
                                      </div>
                                    </div>
                                  </button>
                                ) : (
                                  <a
                                    href={drop.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                  >
                                    <ScheduleCoverThumb title={drop.title} coverImage={resolvedCover} />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)] hover:underline">
                                        {drop.title}
                                      </div>
                                      <div className="truncate text-[12px] text-[var(--ink-muted)]">
                                        {meta.label} · {drop.chapterLabel} · {rel}
                                      </div>
                                    </div>
                                  </a>
                                )}

                                <div className="shrink-0">
                                  {vaultMatch ? (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      className="h-8 px-3"
                                      onClick={() => void onIncrement(vaultMatch)}
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      <span>Ch. 1</span>
                                    </Button>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      disabled={busy}
                                      className="h-8 px-3"
                                      onClick={() => void handleQuickPlanClick(planMedia, drop.chapterId)}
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

                          {(hiddenCount > 0 || dropsExpanded) && totalDropsCount > 6 && (
                            <button
                              type="button"
                              onClick={() => setDropsExpanded((prev) => !prev)}
                              className="block w-full cursor-pointer px-3.5 py-2 text-center text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
                            >
                              {dropsExpanded ? "Show fewer" : `Show ${hiddenCount} more drops`}
                            </button>
                          )}
                        </div>
                      )}
                    </section>
                    );
                  })()}
                </aside>
              </div>

              {/* Serializing Manga & Manhwa Index Grid */}
              {formatFilter !== "anime" && !myVaultOnly && (
                <section className="space-y-4 border-t border-[var(--border-subtle)] pt-8">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-editorial text-[16px] italic text-[var(--ink-secondary)]">
                        Ongoing
                      </span>
                      <h2 className="font-display text-[21px] font-semibold text-[var(--ink-primary)]">
                        Actively serializing
                      </h2>
                    </div>
                    <span className="text-[12.5px] text-[var(--ink-muted)]">
                      Live Manga &amp; Manhwa
                    </span>
                  </div>

                  {readingFeedLoading && ongoingReading.length === 0 ? (
                    <div className="av-tactile-card flex items-center gap-2.5 rounded-[var(--r-xl)] p-5 text-[14px] text-[var(--ink-secondary)]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Loading ongoing releases…</span>
                    </div>
                  ) : (
                    <div className="scrollbar-none -mx-3.5 flex snap-x snap-proximity gap-3 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-4 xl:grid-cols-5">
                      {ongoingReading.map((m, idx) => (
                        <div key={m.anilistId} className="w-[112px] shrink-0 snap-start sm:w-auto">
                          {renderPosterCard(m, { indexLabel: String(idx + 1).padStart(2, "0") })}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* ================= RECOMMENDATIONS CONTENT ================= */}
          {tab === "recommendations" && (
            <div className="space-y-8">
              {/* Editorial Recommendation Spotlight Split Card */}
              {recSpotlight && (
                <section
                  aria-label="Featured recommendation"
                  style={coverVars(recSpotlight.media.accentColor)}
                  className="cover-tone av-tactile-card relative overflow-hidden rounded-[var(--r-xl)] p-3.5 sm:p-7"
                >
                  <div aria-hidden="true" className="av-grain pointer-events-none absolute inset-0" />
                  <div className="relative grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_164px] sm:gap-6 lg:grid-cols-[minmax(0,1.3fr)_186px]">
                    <div className="min-w-0 space-y-3 sm:space-y-3.5">
                      <div className="flex items-start gap-3 sm:block">
                        {recSpotlight.media.coverImage && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMedia({ media: recSpotlight.media, reason: recSpotlight.reason })
                            }
                            aria-label={`Inspect ${recSpotlight.media.title}`}
                            className="av-tactile-card aspect-[2/3] w-[64px] shrink-0 cursor-pointer overflow-hidden rounded-[var(--r-md)] sm:hidden"
                          >
                            <img
                              src={recSpotlight.media.coverImage}
                              alt={recSpotlight.media.title}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium sm:gap-2 sm:text-[13px]">
                            <span className="font-editorial text-[14px] italic text-[var(--tone)] sm:text-[15.5px]">
                              {recSpotlight.reason}
                            </span>
                            <Badge variant="secondary">
                              {CONTENT_TYPES[recSpotlight.media.contentType].label}
                            </Badge>
                            {recSpotlight.media.averageScore ? (
                              <span className="num inline-flex items-center gap-1 rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] sm:px-2 sm:text-[11.5px]">
                                <Star className="h-3 w-3 fill-current text-[var(--st-on_hold)]" />
                                {recSpotlight.media.averageScore}%
                              </span>
                            ) : null}
                          </div>

                          <h2 className="font-display line-clamp-2 text-[19px] font-semibold leading-[1.06] tracking-[-0.03em] head-balance text-[var(--ink-primary)] sm:text-[clamp(1.6rem,3.6vw,2.65rem)] sm:leading-[1.02] sm:tracking-[-0.035em]">
                            {recSpotlight.media.title}
                          </h2>
                        </div>
                      </div>

                      {recSpotlight.media.description && (
                        <p className="line-clamp-2 max-w-[64ch] text-[12.5px] leading-relaxed text-[var(--ink-secondary)] sm:line-clamp-3 sm:text-[13.5px]">
                          {recSpotlight.media.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 sm:gap-2.5 sm:pt-1">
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
                        {isReadableFormat(recSpotlight.media.contentType) && (() => {
                          const target =
                            readTargets[`media-${recSpotlight.media.anilistId}`] ??
                            getImmediateReadTarget({ title: recSpotlight.media.title });
                          return (
                            <Button variant="ghost" asChild title={target.label}>
                              <a href={target.url} target="_blank" rel="noreferrer">
                                <BookOpen className="h-4 w-4" />
                                <span>Read</span>
                              </a>
                            </Button>
                          );
                        })()}
                      </div>
                    </div>

                    {recSpotlight.media.coverImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewMedia({ media: recSpotlight.media, reason: recSpotlight.reason })
                        }
                        className="av-tactile-card hidden aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-[var(--r-lg)] sm:block"
                      >
                        <img
                          src={recSpotlight.media.coverImage}
                          alt={recSpotlight.media.title}
                          className="av-poster-img h-full w-full object-cover"
                        />
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* Genre filter rail */}
              <div className="scrollbar-none -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
                {GENRE_OPTIONS.map((genre) => {
                  const active = recGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => setRecGenre(genre)}
                      className={cn(
                        "h-7.5 shrink-0 cursor-pointer rounded-[var(--r-sm)] border px-3 text-[12px] font-medium transition-all",
                        active
                          ? "av-keycap text-[var(--ink-primary)]"
                          : "border-transparent bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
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
                <div className="av-tactile-card flex items-center gap-2.5 rounded-[var(--r-xl)] p-6 text-[14px] text-[var(--ink-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Curating recommendations from AniList…</span>
                </div>
              ) : (
                <div className="space-y-10">
                  {remainingVaultRecs.length > 0 && (
                    <section className="space-y-4 border-t border-[var(--border-subtle)] pt-8">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-editorial text-[16px] italic text-[var(--ink-secondary)]">
                            Curated
                          </span>
                          <h2 className="font-display text-[21px] font-semibold text-[var(--ink-primary)]">
                            Paired with your vault
                          </h2>
                        </div>
                        <span className="num text-[13px] text-[var(--ink-muted)]">
                          {remainingVaultRecs.length} picks
                        </span>
                      </div>
                      <div className="scrollbar-none -mx-3.5 flex snap-x snap-proximity gap-3 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-4 xl:grid-cols-5">
                        {remainingVaultRecs.map((item, idx) => (
                          <div key={item.media.anilistId} className="w-[112px] shrink-0 snap-start sm:w-auto">
                            {renderPosterCard(item.media, {
                              indexLabel: String(idx + 1).padStart(2, "0"),
                              subtitle: item.basedOnTitle
                                ? `Like ${item.basedOnTitle}`
                                : undefined,
                            })}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="space-y-4 border-t border-[var(--border-subtle)] pt-8">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-editorial text-[16px] italic text-[var(--ink-secondary)]">
                          Index
                        </span>
                        <h2 className="font-display text-[21px] font-semibold text-[var(--ink-primary)]">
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
                      </div>
                      {recMode === "for_you" && topGenres.length > 1 && recGenre === "all" && (
                        <span className="text-[12.5px] text-[var(--ink-muted)]">
                          Favorite genres: {topGenres.join(", ")}
                        </span>
                      )}
                    </div>

                    {remainingDiscover.length === 0 ? (
                      <div className="av-recessed rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-5 py-12 text-center">
                        <Compass className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
                        <p className="font-display mt-2 text-[17px] font-semibold">
                          No matching picks found
                        </p>
                        <p className="mt-1 text-[13.5px] text-[var(--ink-secondary)]">
                          Try switching formats or selecting another genre.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-x-2.5 gap-y-5 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 md:grid-cols-4 xl:grid-cols-5">
                        {remainingDiscover.map((m, idx) =>
                          renderPosterCard(m, {
                            indexLabel: String(idx + 1).padStart(2, "0"),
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
      )}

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
                  {isReadableFormat(previewMedia.media.contentType) && (() => {
                    const target =
                      readTargets[`media-${previewMedia.media.anilistId}`] ??
                      getImmediateReadTarget({
                        title: previewMedia.media.title,
                        readUrl: previewVaultMatch?.readUrl,
                      });
                    return (
                      <Button variant="secondary" asChild title={target.label}>
                        <a href={target.url} target="_blank" rel="noreferrer">
                          <BookOpen className="h-4 w-4" />
                          <span>{target.source === "mangadex_chapter" ? target.badge : "Read"}</span>
                        </a>
                      </Button>
                    );
                  })()}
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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { CalendarDays, Moon, Plus, Search, Settings, Sun, X } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { ContinueHero } from "@/components/ContinueHero";
import { EntryDetailDrawer } from "@/components/EntryDetailDrawer";
import { EntryFormDialog } from "@/components/EntryFormDialog";
import { AniVaultView } from "@/components/AniVaultView";
import { LibraryPulse } from "@/components/LibraryPulse";
import { LibraryView, type GridDensity } from "@/components/LibraryView";
import { POSTER_GRID, PosterCard } from "@/components/PosterCard";
import { Rail, RailItem } from "@/components/Rail";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/ui/brand-mark";
import { Input } from "@/components/ui/input";
import { Toaster, type ToastItem } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  createEntryApi,
  deleteEntryApi,
  isNativeApp,
  loadDatabase,
  replaceEntriesApi,
  resetSamplesApi,
  saveThemeApi,
  updateEntryApi,
} from "@/lib/api";
import {
  fetchWeeklyAnimeSchedule,
  type AiringScheduleItem,
  type AniListSuggestion,
} from "@/lib/anilist";
import {
  buildProgressStepPatch,
  getProgressRatio,
  getWeekdayId,
  type AniVaultTab,
  type AppRealm,
  type ContentType,
  type LibraryEntry,
  type NavSection,
  type PersonalStatus,
  type ReleaseStatus,
  type SortKey,
  type ThemeMode,
  type ViewMode,
} from "@/types/library";

const VIEW_HEADERS: Record<NavSection, { title: string; subtitle: string }> = {
  overview: { title: "Overview", subtitle: "Pick up where you left off." },
  library: { title: "Library", subtitle: "Everything you track, across every format and shelf." },
  reading: { title: "Reading", subtitle: "Manga and manhwa you are reading right now." },
  watching: { title: "Watching", subtitle: "Anime you are working through." },
  completed: { title: "Completed", subtitle: "Finished, rated and kept." },
  on_hold: { title: "On hold", subtitle: "Paused, ready when you are." },
  dropped: { title: "Dropped", subtitle: "Stopped following, kept for reference." },
  planned: { title: "Planned", subtitle: "Queued up and waiting for episode or chapter one." },
};

function HomeSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true" aria-label="Loading your library">
      <div className="av-skeleton h-[430px] w-full sm:h-[490px]" />
      <div className="mx-auto max-w-[1360px] space-y-10 px-4 sm:px-6 lg:px-10">
        <div className="av-skeleton h-[76px] rounded-[var(--r-xl)]" />
        <div className="space-y-4">
          <div className="av-skeleton h-6 w-44 rounded-full" />
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="w-[140px] shrink-0 space-y-2.5 sm:w-[164px] lg:w-[176px]">
                <div className="av-skeleton aspect-[2/3] rounded-[14px]" />
                <div className="av-skeleton h-3.5 w-3/4 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [backendConnected, setBackendConnected] = useState(false);
  const [dbPath, setDbPath] = useState<string | undefined>(undefined);

  const [realm, setRealm] = useState<AppRealm>(() => {
    try {
      return localStorage.getItem("anivault.activeRealm.v1") === "my_vault"
        ? "my_vault"
        : "anivault";
    } catch {
      return "anivault";
    }
  });
  const [aniVaultTab, setAniVaultTab] = useState<AniVaultTab>("schedule");
  const [activeSection, setActiveSection] = useState<NavSection>("overview");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<ContentType | "all">("all");
  const [personalFilter, setPersonalFilter] = useState<PersonalStatus | "all">("all");
  const [releaseFilter, setReleaseFilter] = useState<ReleaseStatus | "all">("all");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("updated");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [gridDensity, setGridDensity] = useState<GridDensity>(() => {
    try {
      return localStorage.getItem("anivault.gridDensity.v1") === "compact"
        ? "compact"
        : "comfortable";
    } catch {
      return "comfortable";
    }
  });
  const [groupByShelf, setGroupByShelf] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("anivault.groupByShelf.v1");
      return v === null ? true : v === "true";
    } catch {
      return true;
    }
  });

  const [themeMode, setThemeMode] = useState<ThemeMode>("dark");
  const [systemDark, setSystemDark] = useState(true);

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [spotlightEntryId, setSpotlightEntryId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
  const [prefillSuggestion, setPrefillSuggestion] = useState<AniListSuggestion | null>(null);
  const [todayAirings, setTodayAirings] = useState<AiringScheduleItem[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);
  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-1), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), 6000);
    },
    [dismissToast]
  );

  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mql.matches);
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    let active = true;
    loadDatabase().then(({ db, backendConnected: connected }) => {
      if (!active) return;
      setEntries(db.entries);
      setThemeMode(db.prefs?.theme || "dark");
      setBackendConnected(connected);
      setDbPath(db.dbPath);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const resolvedTheme: "dark" | "light" =
    themeMode === "system" ? (systemDark ? "dark" : "light") : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(resolvedTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", resolvedTheme === "dark" ? "#08090d" : "#f3f3ef");
    }
  }, [resolvedTheme]);

  const hasOpenOverlay = Boolean(selectedEntryId || formOpen || settingsOpen);
  const overlayStateRef = useRef({
    selectedEntryId,
    formOpen,
    settingsOpen,
    realm,
    aniVaultTab,
    activeSection,
    fromPopstate: false,
  });
  overlayStateRef.current.selectedEntryId = selectedEntryId;
  overlayStateRef.current.formOpen = formOpen;
  overlayStateRef.current.settingsOpen = settingsOpen;
  overlayStateRef.current.realm = realm;
  overlayStateRef.current.aniVaultTab = aniVaultTab;
  overlayStateRef.current.activeSection = activeSection;

  useEffect(() => {
    if (isNativeApp()) return;
    if (hasOpenOverlay) {
      if (!window.history.state?.avOverlay) {
        window.history.pushState({ avOverlay: true }, "");
      }
    } else if (!overlayStateRef.current.fromPopstate && window.history.state?.avOverlay) {
      window.history.back();
    }
    overlayStateRef.current.fromPopstate = false;
  }, [hasOpenOverlay]);

  useEffect(() => {
    if (isNativeApp()) {
      const listenerPromise = CapApp.addListener("backButton", () => {
        const s = overlayStateRef.current;
        if (s.settingsOpen) setSettingsOpen(false);
        else if (s.formOpen) {
          setFormOpen(false);
          setEditingEntry(null);
          setPrefillSuggestion(null);
        } else if (s.selectedEntryId) setSelectedEntryId(null);
        else if (s.realm === "my_vault" && s.activeSection !== "overview") setActiveSection("overview");
        else if (s.realm === "anivault" && s.aniVaultTab !== "schedule") setAniVaultTab("schedule");
        else void CapApp.minimizeApp();
      });
      return () => {
        void listenerPromise.then((handle) => handle.remove());
      };
    }

    const onPopState = () => {
      const s = overlayStateRef.current;
      if (!s.settingsOpen && !s.formOpen && !s.selectedEntryId) {
        return;
      }
      s.fromPopstate = true;
      if (s.settingsOpen) setSettingsOpen(false);
      else if (s.formOpen) {
        setFormOpen(false);
        setEditingEntry(null);
        setPrefillSuggestion(null);
      } else if (s.selectedEntryId) setSelectedEntryId(null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if ((e.key === "/" && !inEditable) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        setMobileSearchOpen(true);
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const hasActiveAnimeIds = useMemo(
    () =>
      entries.some(
        (e) =>
          e.contentType === "anime" &&
          e.personalStatus !== "completed" &&
          e.personalStatus !== "dropped" &&
          (Boolean(e.anilistId) || Boolean(e.seasons?.some((s) => Boolean(s.anilistId))))
      ),
    [entries]
  );

  useEffect(() => {
    if (loading || !hasActiveAnimeIds) {
      setTodayAirings([]);
      return;
    }
    let cancelled = false;
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    const startUnix = Math.floor(start.getTime() / 1000);
    const endUnix = Math.floor(end.getTime() / 1000) - 1;

    void fetchWeeklyAnimeSchedule(startUnix, endUnix)
      .then((items) => {
        if (!cancelled) setTodayAirings(items);
      })
      .catch(() => {
        // Ignore offline/network errors on passive Home schedule lookup
      });

    return () => {
      cancelled = true;
    };
  }, [loading, hasActiveAnimeIds]);

  const counts = useMemo<Record<NavSection, number>>(
    () => ({
      overview: entries.length,
      library: entries.length,
      reading: entries.filter(
        (e) =>
          e.personalStatus === "in_progress" &&
          (e.contentType === "manga" || e.contentType === "manhwa")
      ).length,
      watching: entries.filter(
        (e) => e.personalStatus === "in_progress" && e.contentType === "anime"
      ).length,
      completed: entries.filter((e) => e.personalStatus === "completed").length,
      on_hold: entries.filter((e) => e.personalStatus === "on_hold").length,
      dropped: entries.filter((e) => e.personalStatus === "dropped").length,
      planned: entries.filter((e) => e.personalStatus === "planned").length,
    }),
    [entries]
  );

  // Unfinished entries sorted most-recently-updated first for Continue Hero & active rails
  const unfinishedByRecent = useMemo(() => {
    return [...entries]
      .filter((e) => e.personalStatus !== "completed" && e.personalStatus !== "dropped")
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [entries]);

  const inProgressSorted = useMemo(
    () => unfinishedByRecent.filter((e) => e.personalStatus === "in_progress"),
    [unfinishedByRecent]
  );

  const spotlightCandidates =
    inProgressSorted.length > 0 ? inProgressSorted : unfinishedByRecent;
  const heroEntry =
    spotlightCandidates.find((e) => e.id === spotlightEntryId) ||
    spotlightCandidates[0] ||
    null;
  const alsoInProgress = inProgressSorted.filter((e) => e.id !== heroEntry?.id);
  const pausedOrPlanned = unfinishedByRecent.filter(
    (e) =>
      e.id !== heroEntry?.id &&
      (e.personalStatus === "on_hold" || e.personalStatus === "planned")
  );

  const availableGenres = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      if (!e.genre) continue;
      for (const raw of e.genre.split(",")) {
        const g = raw.trim();
        if (!g) continue;
        const key = g.toLowerCase();
        if (!map.has(key)) map.set(key, g);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  // Filtered entries for Library & shelf sections
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (activeSection === "reading") {
        if (
          e.personalStatus !== "in_progress" ||
          (e.contentType !== "manga" && e.contentType !== "manhwa")
        ) {
          return false;
        }
      } else if (activeSection === "watching") {
        if (e.personalStatus !== "in_progress" || e.contentType !== "anime") {
          return false;
        }
      } else if (
        activeSection === "completed" ||
        activeSection === "on_hold" ||
        activeSection === "dropped" ||
        activeSection === "planned"
      ) {
        if (e.personalStatus !== activeSection) return false;
      } else if (activeSection === "library" && personalFilter !== "all") {
        if (e.personalStatus !== personalFilter) return false;
      }

      if (formatFilter !== "all" && e.contentType !== formatFilter) return false;
      if (releaseFilter !== "all" && e.releaseStatus !== releaseFilter) return false;
      if (genreFilter !== "all") {
        const target = genreFilter.toLowerCase();
        const entryGenres = (e.genre || "")
          .split(",")
          .map((g) => g.trim().toLowerCase())
          .filter(Boolean);
        if (!entryGenres.includes(target)) return false;
      }

      if (q) {
        const seasonHay = (e.seasons || []).map((s) => s.label).join(" ");
        const hay = `${e.title} ${e.altTitle || ""} ${e.genre || ""} ${seasonHay}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "rating") return (b.rating ?? -1) - (a.rating ?? -1);
      if (sortBy === "progress") return getProgressRatio(b) - getProgressRatio(a);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return list;
  }, [
    entries,
    activeSection,
    personalFilter,
    formatFilter,
    releaseFilter,
    genreFilter,
    searchQuery,
    sortBy,
  ]);

  const overviewSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return entries.filter((e) => {
      const seasonHay = (e.seasons || []).map((s) => s.label).join(" ");
      const hay = `${e.title} ${e.altTitle || ""} ${e.genre || ""} ${seasonHay}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, searchQuery]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) || null,
    [entries, selectedEntryId]
  );

  const handleSelectRealm = useCallback((next: AppRealm) => {
    setRealm(next);
    setSearchQuery("");
    setMobileSearchOpen(false);
    try {
      localStorage.setItem("anivault.activeRealm.v1", next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectAniVault = useCallback((tab: AniVaultTab) => {
    setRealm("anivault");
    setAniVaultTab(tab);
    setSearchQuery("");
    setMobileSearchOpen(false);
    try {
      localStorage.setItem("anivault.activeRealm.v1", "anivault");
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectSection = (section: NavSection) => {
    setRealm("my_vault");
    setActiveSection(section);
    setFormatFilter("all");
    setPersonalFilter("all");
    setReleaseFilter("all");
    setGenreFilter("all");
    try {
      localStorage.setItem("anivault.activeRealm.v1", "my_vault");
    } catch {
      // ignore storage errors
    }
  };

  const handleChangeTheme = async (mode: ThemeMode) => {
    setThemeMode(mode);
    await saveThemeApi(mode);
  };

  const handleToggleTheme = () => {
    handleChangeTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const handleOpenDetail = useCallback((item: LibraryEntry) => {
    setSelectedEntryId(item.id);
  }, []);

  const handleUpdateEntry = useCallback(
    async (id: string, patch: Partial<LibraryEntry>) => {
      const optimisticTime = new Date().toISOString();
      setEntries((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, ...patch, updatedAt: optimisticTime } : item
        )
      );

      const res = await updateEntryApi(id, patch);
      setEntries(res.entries);
      setBackendConnected(res.backendConnected);
    },
    []
  );

  const handleIncrement = useCallback(
    async (entry: LibraryEntry, seasonId?: string) => {
      const step = buildProgressStepPatch(entry, 1, seasonId);
      if (!step) return;

      const optimisticTime = new Date().toISOString();
      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                ...step.patch,
                updatedAt: optimisticTime,
              }
            : item
        )
      );

      pushToast({
        title: entry.title,
        detail: step.toastDetail,
        actionLabel: "Undo",
        onAction: () => {
          void handleUpdateEntry(entry.id, step.previous);
        },
      });

      const res = await updateEntryApi(entry.id, step.patch);
      setEntries(res.entries);
      setBackendConnected(res.backendConnected);
    },
    [handleUpdateEntry, pushToast]
  );

  const handleDecrement = useCallback(async (entry: LibraryEntry, seasonId?: string) => {
    const step = buildProgressStepPatch(entry, -1, seasonId);
    if (!step) return;

    const optimisticTime = new Date().toISOString();
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entry.id
          ? { ...item, ...step.patch, updatedAt: optimisticTime }
          : item
      )
    );

    const res = await updateEntryApi(entry.id, step.patch);
    setEntries(res.entries);
    setBackendConnected(res.backendConnected);
  }, []);

  const handleSaveForm = async (
    payload: Omit<LibraryEntry, "id" | "updatedAt"> & { id?: string }
  ) => {
    if (payload.id) {
      const { id, ...rest } = payload;
      const optimisticTime = new Date().toISOString();
      setEntries((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, ...rest, updatedAt: optimisticTime } : item
        )
      );
      const res = await updateEntryApi(id, rest);
      setEntries(res.entries);
      setBackendConnected(res.backendConnected);
      pushToast({ title: payload.title, detail: "Changes saved" });
    } else {
      const res = await createEntryApi(payload);
      setEntries(res.entries);
      setBackendConnected(res.backendConnected);
      pushToast({ title: payload.title, detail: "Added to your vault" });
    }
    setEditingEntry(null);
    setPrefillSuggestion(null);
  };

  const handleDelete = async (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (selectedEntryId === id) {
      setSelectedEntryId(null);
    }
    const res = await deleteEntryApi(id);
    setEntries(res.entries);
    setBackendConnected(res.backendConnected);
  };

  const handleChangeGridDensity = useCallback((value: GridDensity) => {
    setGridDensity(value);
    try {
      localStorage.setItem("anivault.gridDensity.v1", value);
    } catch {
      // ignore storage failure
    }
  }, []);

  const handleChangeGroupByShelf = useCallback((value: boolean) => {
    setGroupByShelf(value);
    try {
      localStorage.setItem("anivault.groupByShelf.v1", String(value));
    } catch {
      // ignore storage failure
    }
  }, []);

  const handleResetFilters = () => {
    setSearchQuery("");
    setFormatFilter("all");
    setPersonalFilter("all");
    setReleaseFilter("all");
    setGenreFilter("all");
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    formatFilter !== "all" ||
    (activeSection === "library" && personalFilter !== "all") ||
    releaseFilter !== "all" ||
    genreFilter !== "all";

  const goLibrary = (personal: PersonalStatus | "all" = "all", format: ContentType | "all" = "all") => {
    setRealm("my_vault");
    setActiveSection("library");
    setFormatFilter(format);
    setPersonalFilter(personal);
    setReleaseFilter("all");
  };

  const openAdd = () => {
    setEditingEntry(null);
    setPrefillSuggestion(null);
    setFormOpen(true);
  };

  const handleOpenAddWithPrefill = useCallback((media: AniListSuggestion) => {
    setEditingEntry(null);
    setPrefillSuggestion(media);
    setFormOpen(true);
  }, []);

  const handleQuickPlan = useCallback(
    async (media: AniListSuggestion) => {
      const res = await createEntryApi({
        title: media.title,
        altTitle: media.altTitle,
        contentType: media.contentType,
        personalStatus: "planned",
        releaseStatus: media.releaseStatus,
        currentProgress: 0,
        totalProgress: media.totalProgress,
        genre: media.genre,
        coverImage: media.coverImage || undefined,
        bannerImage: media.bannerImage,
        accentColor: media.accentColor,
        anilistId: media.anilistId,
        anilistUrl: media.anilistUrl,
        isSample: false,
      });
      setEntries(res.entries);
      setBackendConnected(res.backendConnected);
      pushToast({ title: media.title, detail: "Added to Planned" });
    },
    [pushToast]
  );

  const droppingToday = useMemo(() => {
    const todayId = getWeekdayId();
    const byAni = new Map<number, LibraryEntry>();
    for (const e of entries) {
      if (e.anilistId) byAni.set(e.anilistId, e);
      for (const s of e.seasons || []) {
        if (s.anilistId) byAni.set(s.anilistId, e);
      }
    }

    const items: Array<{ key: string; entry: LibraryEntry; subtitle: string }> = [];
    const seenIds = new Set<string>();

    for (const air of todayAirings) {
      const match = byAni.get(air.media.anilistId);
      if (
        match &&
        match.personalStatus !== "completed" &&
        match.personalStatus !== "dropped" &&
        !seenIds.has(match.id)
      ) {
        seenIds.add(match.id);
        const clock = new Date(air.airingAt * 1000).toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        });
        items.push({
          key: `air-${air.scheduleId}`,
          entry: match,
          subtitle: `Ep. ${air.episode} · ${clock}`,
        });
      }
    }

    for (const e of entries) {
      if (
        e.releaseDay === todayId &&
        e.personalStatus !== "completed" &&
        e.personalStatus !== "dropped" &&
        !seenIds.has(e.id)
      ) {
        seenIds.add(e.id);
        items.push({
          key: `day-${e.id}`,
          entry: e,
          subtitle: e.contentType === "anime" ? "Airs today" : "Drops today",
        });
      }
    }

    return items;
  }, [entries, todayAirings]);

  const averageRating = useMemo(() => {
    const rated = entries.filter((e) => typeof e.rating === "number" && e.rating > 0);
    if (rated.length === 0) return null;
    return rated.reduce((sum, e) => sum + (e.rating as number), 0) / rated.length;
  }, [entries]);

  const recentlyCompleted = useMemo(
    () =>
      entries
        .filter((e) => e.personalStatus === "completed")
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 14),
    [entries]
  );

  const themeToggleButton = (
    <Button
      type="button"
      variant="secondary"
      size="icon"
      onClick={handleToggleTheme}
      data-testid="theme-toggle-btn"
      aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className="h-8 w-8 rounded-full sm:h-9 sm:w-9"
    >
      {resolvedTheme === "dark" ? (
        <Sun className="h-4 w-4 sm:h-[17px] sm:w-[17px]" />
      ) : (
        <Moon className="h-4 w-4 sm:h-[17px] sm:w-[17px]" />
      )}
    </Button>
  );

  const NAV_PILLS: Array<{ id: NavSection; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "library", label: "Library" },
    { id: "watching", label: "Watching" },
    { id: "reading", label: "Reading" },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        {/* Row 1: Clean Brand Anchor Left · Bold Masthead Center · Search & Actions Right */}
        <div className="mx-auto grid max-w-[1360px] grid-cols-2 items-center gap-x-2 gap-y-2 px-4 pt-2.5 pb-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4 sm:px-6 sm:pt-3 lg:px-10">
          {/* Left wing: BrandMark alone */}
          <div className="order-1 flex items-center gap-2.5 justify-self-start">
            <button
              type="button"
              onClick={() => handleSelectAniVault("schedule")}
              className="flex shrink-0 cursor-pointer items-center rounded-[var(--r-md)] transition-opacity hover:opacity-85"
              aria-label="AniVault home"
            >
              <BrandMark className="h-7 w-7 sm:h-8 sm:w-8" />
            </button>
            <span
              className="hidden h-2 w-2 rounded-full xl:inline-block"
              style={{
                background: backendConnected ? "var(--st-completed)" : "var(--st-watching)",
              }}
              title={
                backendConnected
                  ? "Connected to local db.json server"
                  : isNativeApp()
                    ? "Saved natively on this device"
                    : "Saved on this device"
              }
            />
          </div>

          {/* Centerpiece: Bold Main Header Switcher */}
          <nav
            role="tablist"
            aria-label="Main workspaces"
            className="order-3 col-span-2 flex items-center justify-center gap-5 justify-self-center sm:order-2 sm:col-span-1 sm:gap-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={realm === "anivault"}
              data-testid="realm-anivault-btn"
              onClick={() => handleSelectRealm("anivault")}
              className={cn(
                "font-display relative flex shrink-0 cursor-pointer flex-col items-center px-1 pb-2 pt-0.5 text-[22px] font-bold leading-none tracking-[-0.04em] transition-colors sm:text-[26px] lg:text-[28px]",
                realm === "anivault"
                  ? "text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]"
              )}
            >
              <span>AniVault</span>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.5 h-[2.5px] w-5 rounded-full transition-opacity duration-200",
                  realm === "anivault"
                    ? "bg-[var(--accent-default)] opacity-100"
                    : "opacity-0"
                )}
              />
            </button>

            <span
              aria-hidden="true"
              className="mb-2 h-4 w-px shrink-0 bg-[var(--border-strong)] sm:h-5"
            />

            <button
              type="button"
              role="tab"
              aria-selected={realm === "my_vault"}
              data-testid="realm-myvault-btn"
              onClick={() => handleSelectRealm("my_vault")}
              className={cn(
                "font-display relative flex shrink-0 cursor-pointer flex-col items-center px-1 pb-2 pt-0.5 text-[22px] font-bold leading-none tracking-[-0.04em] transition-colors sm:text-[26px] lg:text-[28px]",
                realm === "my_vault"
                  ? "text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]"
              )}
            >
              <span className="inline-flex items-baseline gap-1.5">
                <span>My-Vault</span>
                <span
                  className={cn(
                    "num font-sans text-[11.5px] font-semibold tracking-normal",
                    realm === "my_vault" ? "text-[var(--ink-secondary)]" : "text-[var(--ink-muted)]"
                  )}
                >
                  {counts.library}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.5 h-[2.5px] w-5 rounded-full transition-opacity duration-200",
                  realm === "my_vault"
                    ? "bg-[var(--accent-default)] opacity-100"
                    : "opacity-0"
                )}
              />
            </button>
          </nav>

          {/* Right wing: Search · Theme · Settings · Add */}
          <div className="order-2 flex shrink-0 items-center justify-end gap-1.5 justify-self-end sm:order-3 sm:gap-2">
            <div className="relative hidden xl:block xl:w-[210px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--ink-muted)]" />
              <Input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={realm === "anivault" ? "Search AniList" : "Search My-Vault"}
                aria-label={realm === "anivault" ? "Search AniList" : "Search My-Vault"}
                data-testid="global-search-input"
                className="h-9 rounded-full bg-[var(--bg-surface)] pl-9 pr-8 text-[13px] [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-interactive)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-[var(--border-strong)] px-1.5 text-[11px] font-medium text-[var(--ink-muted)]"
                >
                  /
                </kbd>
              )}
            </div>

            <Button
              type="button"
              variant={mobileSearchOpen || Boolean(searchQuery) ? "default" : "secondary"}
              size="icon"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              aria-label="Toggle search"
              className="h-8 w-8 shrink-0 rounded-full sm:h-9 sm:w-9 xl:hidden"
            >
              <Search className="h-4 w-4" />
            </Button>
            {themeToggleButton}
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              data-testid="settings-btn"
              aria-label="Settings and backup"
              className="h-8 w-8 rounded-full sm:h-9 sm:w-9"
            >
              <Settings className="h-4 w-4 sm:h-[17px] sm:w-[17px]" />
            </Button>
            <Button
              type="button"
              onClick={openAdd}
              data-testid="add-title-btn"
              className="hidden h-9 rounded-full pl-3.5 pr-4 sm:inline-flex"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>Add title</span>
            </Button>
          </div>
        </div>

        {/* Row 2: Modern Floating Centered Section Capsule */}
        <div className="mx-auto max-w-[1360px] px-3 pb-2.5 pt-0.5 sm:px-6 lg:px-10">
          {realm === "anivault" ? (
            <nav
              aria-label="AniVault sections"
              className="scrollbar-none mx-auto flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-1"
            >
              {(
                [
                  { id: "schedule", label: "Schedule" },
                  { id: "recommendations", label: "Recommendations" },
                ] as const
              ).map((item) => {
                const active = aniVaultTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-nav={`anivault-${item.id}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => handleSelectAniVault(item.id)}
                    className={cn(
                      "inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-[var(--bg-interactive)] text-[var(--ink-primary)] ring-1 ring-white/10"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[var(--accent-default)]"
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          ) : (
            <nav
              aria-label="My-Vault sections"
              className="scrollbar-none mx-auto flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-1"
            >
              {NAV_PILLS.map((item) => {
                const isSubShelf =
                  activeSection === "planned" ||
                  activeSection === "on_hold" ||
                  activeSection === "completed" ||
                  activeSection === "dropped";
                const active =
                  item.id === "library"
                    ? activeSection === "library" || isSubShelf
                    : activeSection === item.id;
                const dotColor =
                  item.id === "watching"
                    ? "var(--st-watching)"
                    : item.id === "reading"
                      ? "var(--st-reading)"
                      : "var(--accent-default)";
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-nav={item.id}
                    aria-current={active ? "page" : undefined}
                    onClick={() => handleSelectSection(item.id)}
                    className={cn(
                      "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium transition-colors sm:px-3.5 sm:text-[13px]",
                      active
                        ? "bg-[var(--bg-interactive)] text-[var(--ink-primary)] ring-1 ring-white/10"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: dotColor }}
                      />
                    )}
                    <span>{item.label}</span>
                    {item.id !== "overview" && (
                      <span
                        className={cn(
                          "num text-[11.5px]",
                          active ? "text-[var(--ink-secondary)]" : "text-[var(--ink-muted)]"
                        )}
                      >
                        {counts[item.id]}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {(mobileSearchOpen || Boolean(searchQuery)) && (
          <div className="border-t border-[var(--border-subtle)] px-3 py-2 xl:hidden">
            <div className="relative mx-auto max-w-[460px]">
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[var(--ink-muted)]" />
              <Input
                type="search"
                autoFocus={mobileSearchOpen}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={realm === "anivault" ? "Search AniList" : "Search My-Vault"}
                aria-label={realm === "anivault" ? "Search AniList" : "Search My-Vault"}
                className="h-9 rounded-full bg-[var(--bg-surface)] pl-10 pr-10 text-[13.5px] [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="w-full flex-1 pb-24 sm:pb-12">
        <div
          key={
            loading
              ? "loading"
              : realm === "anivault"
                ? `anivault-${aniVaultTab}`
                : activeSection === "overview" && searchQuery.trim()
                  ? "overview-search"
                  : `vault-${activeSection}`
          }
          className="av-screen-enter"
        >
          {loading ? (
            <HomeSkeleton />
          ) : realm === "anivault" ? (
            <AniVaultView
              entries={entries}
              tab={aniVaultTab}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery("")}
              onOpenDetail={handleOpenDetail}
              onIncrement={handleIncrement}
              onQuickPlan={handleQuickPlan}
              onOpenAddWithPrefill={handleOpenAddWithPrefill}
            />
          ) : activeSection === "overview" ? (
            searchQuery.trim() ? (
              <section className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8">
                <div className="flex items-center justify-between gap-3">
                  <h1 className="font-display text-[28px] font-semibold head-balance">
                    {overviewSearchMatches.length}{" "}
                    {overviewSearchMatches.length === 1 ? "result" : "results"} for &ldquo;{searchQuery.trim()}&rdquo;
                  </h1>
                  <Button variant="ghost" size="sm" onClick={() => setSearchQuery("")}>
                    Clear search
                  </Button>
                </div>
                {overviewSearchMatches.length === 0 ? (
                  <div className="rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-6 py-14 text-center">
                    <p className="font-display text-[20px] font-semibold">Nothing in your vault matches</p>
                    <p className="mx-auto mt-1.5 max-w-sm text-[14px] text-[var(--ink-secondary)]">
                      Check the spelling, or add it from AniList.
                    </p>
                    <Button className="mt-5" onClick={openAdd}>
                      <Plus className="h-4 w-4" />
                      <span>Add title</span>
                    </Button>
                  </div>
                ) : (
                  <div className={POSTER_GRID}>
                    {overviewSearchMatches.map((entry) => (
                      <PosterCard
                        key={entry.id}
                        entry={entry}
                        onOpenDetail={handleOpenDetail}
                        onIncrement={handleIncrement}
                        showStatusSubline
                      />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <div>
                <ContinueHero
                  heroEntry={heroEntry}
                  candidates={spotlightCandidates}
                  onSelectHero={(item) => setSpotlightEntryId(item.id)}
                  onLog={handleIncrement}
                  onOpenDetail={handleOpenDetail}
                  onAdd={openAdd}
                />

                <div className="mx-auto max-w-[1360px] space-y-11 px-4 pt-8 sm:px-6 lg:px-10 lg:pt-10">
                  {entries.length > 0 && (
                    <LibraryPulse counts={counts} averageRating={averageRating} onSelect={handleSelectSection} />
                  )}

                  {droppingToday.length > 0 && (
                    <section className="space-y-3" aria-label="Dropping today">
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="flex items-center gap-2 font-display text-[20px] font-semibold text-[var(--ink-primary)]">
                          <CalendarDays className="h-4.5 w-4.5 text-[var(--accent-default)]" />
                          <span>Dropping today</span>
                          <span className="num text-[14px] font-medium text-[var(--ink-muted)]">
                            {droppingToday.length}
                          </span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => handleSelectAniVault("schedule")}
                          className="cursor-pointer rounded-[var(--r-sm)] px-2 py-1 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
                        >
                          Open in AniVault
                        </button>
                      </div>
                      <div className="scrollbar-none -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
                        {droppingToday.map(({ key, entry, subtitle }) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleOpenDetail(entry)}
                            className="flex min-w-[230px] max-w-[280px] shrink-0 cursor-pointer items-center gap-3 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
                          >
                            <div className="h-12 w-9 shrink-0 overflow-hidden rounded-[6px] bg-[var(--bg-interactive)]">
                              {entry.coverImage ? (
                                <img
                                  src={entry.coverImage}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="font-display flex h-full w-full items-center justify-center text-[13px] font-semibold">
                                  {entry.title.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)]">
                                {entry.title}
                              </div>
                              <div className="truncate text-[12px] font-medium text-[var(--accent-default)]">
                                {subtitle}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {alsoInProgress.length > 0 && (
                    <Rail
                      title="Jump back in"
                      count={alsoInProgress.length}
                      actionLabel="See all"
                      onAction={() => goLibrary("in_progress")}
                    >
                      {alsoInProgress.map((entry) => (
                        <RailItem key={entry.id}>
                          <PosterCard
                            entry={entry}
                            onOpenDetail={handleOpenDetail}
                            onIncrement={handleIncrement}
                          />
                        </RailItem>
                      ))}
                    </Rail>
                  )}

                  {pausedOrPlanned.length > 0 && (
                    <Rail
                      title="Up next"
                      count={pausedOrPlanned.length}
                      actionLabel="See planned"
                      onAction={() => handleSelectSection("planned")}
                    >
                      {pausedOrPlanned.map((entry) => (
                        <RailItem key={entry.id}>
                          <PosterCard
                            entry={entry}
                            onOpenDetail={handleOpenDetail}
                            onIncrement={handleIncrement}
                            showStatusSubline
                          />
                        </RailItem>
                      ))}
                    </Rail>
                  )}

                  {recentlyCompleted.length > 0 && (
                    <Rail
                      title="Recently finished"
                      count={counts.completed}
                      actionLabel="See completed"
                      onAction={() => handleSelectSection("completed")}
                    >
                      {recentlyCompleted.map((entry) => (
                        <RailItem key={entry.id}>
                          <PosterCard
                            entry={entry}
                            onOpenDetail={handleOpenDetail}
                            onIncrement={handleIncrement}
                          />
                        </RailItem>
                      ))}
                    </Rail>
                  )}
                </div>
              </div>
            )
          ) : (
            <div className="mx-auto max-w-[1360px] px-4 pt-6 sm:px-6 lg:px-10 lg:pt-8">
              <LibraryView
                heading={VIEW_HEADERS[activeSection].title}
                subheading={VIEW_HEADERS[activeSection].subtitle}
                entries={filteredEntries}
                activeSection={activeSection}
                counts={counts}
                onSelectSection={handleSelectSection}
                formatFilter={formatFilter}
                onChangeFormatFilter={setFormatFilter}
                personalFilter={personalFilter}
                onChangePersonalFilter={setPersonalFilter}
                releaseFilter={releaseFilter}
                onChangeReleaseFilter={setReleaseFilter}
                genreFilter={genreFilter}
                onChangeGenreFilter={setGenreFilter}
                availableGenres={availableGenres}
                sortBy={sortBy}
                onChangeSortBy={setSortBy}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                gridDensity={gridDensity}
                onChangeGridDensity={handleChangeGridDensity}
                groupByShelf={groupByShelf}
                onChangeGroupByShelf={handleChangeGroupByShelf}
                hidePersonalFilter={activeSection !== "library"}
                onResetFilters={handleResetFilters}
                hasActiveFilters={hasActiveFilters}
                onOpenDetail={handleOpenDetail}
                onIncrement={handleIncrement}
                onOpenAdd={openAdd}
              />
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1360px] px-4 pb-24 text-[12.5px] text-[var(--ink-muted)] sm:px-6 sm:pb-8 lg:px-10">
        <a
          href="https://anilist.co"
          target="_blank"
          rel="noreferrer"
          className="rounded-[4px] transition-colors hover:text-[var(--ink-primary)]"
        >
          Artwork and metadata from AniList
        </a>
      </footer>

      <BottomNav onAdd={openAdd} />

      <Toaster toasts={toasts} onDismiss={dismissToast} />

      <EntryFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) {
            setEditingEntry(null);
            setPrefillSuggestion(null);
          }
        }}
        initialEntry={editingEntry}
        prefillSuggestion={prefillSuggestion}
        onSave={handleSaveForm}
      />

      <EntryDetailDrawer
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onOpenChange={(open) => {
          if (!open) setSelectedEntryId(null);
        }}
        onUpdateEntry={handleUpdateEntry}
        onIncrement={handleIncrement}
        onDecrement={handleDecrement}
        onEdit={(item) => {
          setSelectedEntryId(null);
          setEditingEntry(item);
          setFormOpen(true);
        }}
        onDelete={handleDelete}
      />

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        themeMode={themeMode}
        onChangeTheme={handleChangeTheme}
        backendConnected={backendConnected}
        dbPath={dbPath}
        entries={entries}
        onImportEntries={async (imported) => {
          const res = await replaceEntriesApi(imported);
          setEntries(res.entries);
          setBackendConnected(res.backendConnected);
        }}
        onClearSamples={async () => {
          const next = entries.filter((item) => !item.isSample);
          const res = await replaceEntriesApi(next);
          setEntries(res.entries);
          setBackendConnected(res.backendConnected);
        }}
        onRestoreSamples={async () => {
          const res = await resetSamplesApi();
          setEntries(res.entries);
          setBackendConnected(res.backendConnected);
        }}
      />
    </div>
  );
}

export default App;

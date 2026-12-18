import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { ChevronDown, Moon, Plus, Search, Settings, Sun, X } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { ContinueHero } from "@/components/ContinueHero";
import { EntryDetailDrawer } from "@/components/EntryDetailDrawer";
import { EntryFormDialog } from "@/components/EntryFormDialog";
import { LibraryPulse } from "@/components/LibraryPulse";
import { LibraryView, type GridDensity } from "@/components/LibraryView";
import { POSTER_GRID, PosterCard } from "@/components/PosterCard";
import { Rail, RailItem } from "@/components/Rail";
import { SettingsDialog } from "@/components/SettingsDialog";
import { SidebarContent } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/ui/brand-mark";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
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
  buildProgressStepPatch,
  getProgressRatio,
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
  overview: { title: "Home", subtitle: "Pick up where you left off." },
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

  const [activeSection, setActiveSection] = useState<NavSection>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
  const [shelvesMenuOpen, setShelvesMenuOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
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

  const hasOpenOverlay = Boolean(selectedEntryId || formOpen || settingsOpen || mobileNavOpen);
  const overlayStateRef = useRef({
    selectedEntryId,
    formOpen,
    settingsOpen,
    mobileNavOpen,
    activeSection,
    fromPopstate: false,
  });
  overlayStateRef.current.selectedEntryId = selectedEntryId;
  overlayStateRef.current.formOpen = formOpen;
  overlayStateRef.current.settingsOpen = settingsOpen;
  overlayStateRef.current.mobileNavOpen = mobileNavOpen;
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
        } else if (s.selectedEntryId) setSelectedEntryId(null);
        else if (s.mobileNavOpen) setMobileNavOpen(false);
        else if (s.activeSection !== "overview") setActiveSection("overview");
        else void CapApp.minimizeApp();
      });
      return () => {
        void listenerPromise.then((handle) => handle.remove());
      };
    }

    const onPopState = () => {
      const s = overlayStateRef.current;
      if (!s.settingsOpen && !s.formOpen && !s.selectedEntryId && !s.mobileNavOpen) {
        return;
      }
      s.fromPopstate = true;
      if (s.settingsOpen) setSettingsOpen(false);
      else if (s.formOpen) {
        setFormOpen(false);
        setEditingEntry(null);
      } else if (s.selectedEntryId) setSelectedEntryId(null);
      else if (s.mobileNavOpen) setMobileNavOpen(false);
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
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section);
    setFormatFilter("all");
    setPersonalFilter("all");
    setReleaseFilter("all");
    setGenreFilter("all");
    setMobileNavOpen(false);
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
    setActiveSection("library");
    setFormatFilter(format);
    setPersonalFilter(personal);
    setReleaseFilter("all");
    setMobileNavOpen(false);
  };

  const openAdd = () => {
    setEditingEntry(null);
    setFormOpen(true);
  };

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
      className="rounded-full"
    >
      {resolvedTheme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </Button>
  );

  const NAV_PILLS: Array<{ id: NavSection; label: string }> = [
    { id: "overview", label: "Home" },
    { id: "library", label: "Library" },
    { id: "watching", label: "Watching" },
    { id: "reading", label: "Reading" },
  ];

  const EXTRA_SHELVES: Array<{ id: NavSection; label: string; color: string }> = [
    { id: "planned", label: "Planned", color: "var(--st-planned)" },
    { id: "on_hold", label: "On hold", color: "var(--st-on_hold)" },
    { id: "completed", label: "Completed", color: "var(--st-completed)" },
    { id: "dropped", label: "Dropped", color: "var(--st-dropped)" },
  ];

  const onExtraShelf = EXTRA_SHELVES.some((s) => s.id === activeSection);
  const activeExtraShelf = EXTRA_SHELVES.find((s) => s.id === activeSection);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Mobile shelves sheet */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="p-0" hideClose>
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <SidebarContent
            activeSection={activeSection}
            onSelectSection={handleSelectSection}
            counts={counts}
            themeMode={themeMode}
            resolvedTheme={resolvedTheme}
            onToggleTheme={handleToggleTheme}
            onOpenSettings={() => {
              setMobileNavOpen(false);
              setSettingsOpen(true);
            }}
            backendConnected={backendConnected}
          />
        </SheetContent>
      </Sheet>

      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-[1360px] items-center gap-3 px-4 py-2.5 sm:px-6 lg:px-10">
          <button
            type="button"
            onClick={() => handleSelectSection("overview")}
            className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[var(--r-md)] py-1 pr-1 text-left"
            aria-label="AniVault home"
          >
            <BrandMark className="h-8 w-8" />
            <span className="font-display hidden text-[19px] font-semibold tracking-[-0.03em] sm:inline">
              AniVault
            </span>
          </button>

          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 lg:flex"
          >
            {NAV_PILLS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-nav={item.id}
                  aria-current={active ? "page" : undefined}
                  onClick={() => handleSelectSection(item.id)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition-colors",
                    active
                      ? "bg-[var(--action)] text-[var(--action-fg)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  )}
                >
                  <span>{item.label}</span>
                  {item.id !== "overview" && (
                    <span
                      className={cn(
                        "num text-[12px]",
                        active ? "opacity-75" : "text-[var(--ink-muted)]"
                      )}
                    >
                      {counts[item.id]}
                    </span>
                  )}
                </button>
              );
            })}

            <Popover open={shelvesMenuOpen} onOpenChange={setShelvesMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium transition-colors",
                    onExtraShelf
                      ? "bg-[var(--action)] text-[var(--action-fg)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  )}
                >
                  <span>{activeExtraShelf ? activeExtraShelf.label : "Shelves"}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-75" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-56 p-1.5">
                <div className="space-y-0.5">
                  {EXTRA_SHELVES.map((shelf) => {
                    const active = activeSection === shelf.id;
                    return (
                      <button
                        key={shelf.id}
                        type="button"
                        data-nav={shelf.id}
                        onClick={() => {
                          handleSelectSection(shelf.id);
                          setShelvesMenuOpen(false);
                        }}
                        className={cn(
                          "flex h-9 w-full cursor-pointer items-center justify-between rounded-[var(--r-sm)] px-3 text-[13.5px] font-medium transition-colors",
                          active
                            ? "bg-[var(--bg-interactive)] text-[var(--ink-primary)]"
                            : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ background: shelf.color }}
                          />
                          {shelf.label}
                        </span>
                        <span className="num text-[12.5px] text-[var(--ink-muted)]">
                          {counts[shelf.id]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </nav>

          <div className="relative min-w-0 flex-1 lg:ml-auto lg:max-w-[280px] xl:max-w-[340px]">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--ink-muted)]" />
            <Input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles and genres"
              aria-label="Search library"
              data-testid="global-search-input"
              className="rounded-full bg-[var(--bg-surface)] pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-interactive)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-2.5 hidden h-5 min-w-5 items-center justify-center rounded-[6px] border border-[var(--border-strong)] px-1.5 text-[11px] font-medium text-[var(--ink-muted)] lg:inline-flex"
              >
                /
              </kbd>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
            {themeToggleButton}
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              data-testid="settings-btn"
              aria-label="Settings and backup"
              className="rounded-full"
            >
              <Settings className="h-[18px] w-[18px]" />
            </Button>
            <Button
              type="button"
              onClick={openAdd}
              data-testid="add-title-btn"
              className="hidden rounded-full pl-3.5 pr-4 sm:inline-flex"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>Add title</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="w-full flex-1 pb-28 lg:pb-14">
        <div
          key={
            loading
              ? "loading"
              : activeSection === "overview" && searchQuery.trim()
                ? "overview-search"
                : activeSection
          }
          className="av-screen-enter"
        >
          {loading ? (
            <HomeSkeleton />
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

      <footer className="mx-auto w-full max-w-[1360px] px-4 pb-24 text-[12.5px] text-[var(--ink-muted)] sm:px-6 lg:px-10 lg:pb-8">
        <a
          href="https://anilist.co"
          target="_blank"
          rel="noreferrer"
          className="rounded-[4px] transition-colors hover:text-[var(--ink-primary)]"
        >
          Artwork and metadata from AniList
        </a>
      </footer>

      <BottomNav
        active={activeSection}
        onHome={() => handleSelectSection("overview")}
        onLibrary={() => handleSelectSection("library")}
        onAdd={openAdd}
        onShelves={() => setMobileNavOpen(true)}
      />

      <Toaster toasts={toasts} onDismiss={dismissToast} />

      <EntryFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingEntry(null);
        }}
        initialEntry={editingEntry}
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

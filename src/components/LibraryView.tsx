import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Grid3x3,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { POSTER_GRID, POSTER_GRID_COMPACT, PosterCard } from "@/components/PosterCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { coverVars } from "@/lib/colors";
import { cn, prefetchImage } from "@/lib/utils";
import {
  CONTENT_TYPES,
  formatRating,
  formatRelativeDate,
  getDisplayProgress,
  getProgressRatio,
  getShortStatusLabel,
  getStatusVar,
  getUnitNoun,
  PERSONAL_STATUS_META,
  RELEASE_STATUS_META,
  type ContentType,
  type LibraryEntry,
  type NavSection,
  type PersonalStatus,
  type ReleaseStatus,
  type SortKey,
  type ViewMode,
} from "@/types/library";

export type GridDensity = "comfortable" | "compact";

interface LibraryViewProps {
  heading: string;
  subheading: string;
  entries: LibraryEntry[];
  activeSection?: NavSection;
  counts?: Record<NavSection, number>;
  onSelectSection?: (section: NavSection) => void;
  formatFilter: ContentType | "all";
  onChangeFormatFilter: (value: ContentType | "all") => void;
  personalFilter: PersonalStatus | "all";
  onChangePersonalFilter: (value: PersonalStatus | "all") => void;
  releaseFilter: ReleaseStatus | "all";
  onChangeReleaseFilter: (value: ReleaseStatus | "all") => void;
  genreFilter: string;
  onChangeGenreFilter: (value: string) => void;
  availableGenres: string[];
  sortBy: SortKey;
  onChangeSortBy: (value: SortKey) => void;
  viewMode: ViewMode;
  onChangeViewMode: (value: ViewMode) => void;
  gridDensity: GridDensity;
  onChangeGridDensity: (value: GridDensity) => void;
  groupByShelf: boolean;
  onChangeGroupByShelf: (value: boolean) => void;
  hidePersonalFilter?: boolean;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
  onOpenDetail: (entry: LibraryEntry) => void;
  onIncrement: (entry: LibraryEntry) => void;
  onOpenAdd: () => void;
}

const FORMAT_TABS: Array<{ id: ContentType | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "anime", label: "Anime" },
  { id: "manga", label: "Manga" },
  { id: "manhwa", label: "Manhwa" },
];

const SHELF_TABS: Array<{ id: NavSection; label: string }> = [
  { id: "library", label: "All" },
  { id: "watching", label: "Watching" },
  { id: "reading", label: "Reading" },
  { id: "planned", label: "Planned" },
  { id: "on_hold", label: "On hold" },
  { id: "completed", label: "Completed" },
  { id: "dropped", label: "Dropped" },
];

const SHELF_GROUPS: Array<{ status: PersonalStatus; navId: NavSection; label: string }> = [
  { status: "in_progress", navId: "watching", label: "Watching & Reading" },
  { status: "planned", navId: "planned", label: "Planned" },
  { status: "on_hold", navId: "on_hold", label: "On hold" },
  { status: "completed", navId: "completed", label: "Completed" },
  { status: "dropped", navId: "dropped", label: "Dropped" },
];

const COLLAPSED_STORAGE_KEY = "anivault.collapsedShelves.v1";
const SHELF_PREVIEW_LIMIT = 4;
const FLAT_PAGE_SIZE = 15;

function loadCollapsedShelves(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSED_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    // ignore storage errors
  }
  return {};
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter: ${label}`}
      className="av-keycap inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-[var(--r-sm)] pl-2.5 pr-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-interactive)]"
    >
      <span>{label}</span>
      <X className="h-3 w-3 text-[var(--ink-muted)]" />
    </button>
  );
}

export function LibraryView({
  heading,
  subheading: _subheading,
  entries,
  activeSection,
  counts,
  onSelectSection,
  formatFilter,
  onChangeFormatFilter,
  personalFilter,
  onChangePersonalFilter,
  releaseFilter,
  onChangeReleaseFilter,
  genreFilter,
  onChangeGenreFilter,
  availableGenres,
  sortBy,
  onChangeSortBy,
  viewMode,
  onChangeViewMode,
  gridDensity,
  onChangeGridDensity,
  groupByShelf,
  onChangeGroupByShelf,
  hidePersonalFilter = false,
  onResetFilters,
  hasActiveFilters,
  onOpenDetail,
  onIncrement,
  onOpenAdd,
}: LibraryViewProps) {
  const [collapsedShelves, setCollapsedShelves] = useState<Record<string, boolean>>(loadCollapsedShelves);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [flatLimit, setFlatLimit] = useState(FLAT_PAGE_SIZE);

  useEffect(() => {
    setFlatLimit(FLAT_PAGE_SIZE);
    setExpandedGroups({});
  }, [activeSection, formatFilter, personalFilter, releaseFilter, genreFilter, sortBy]);

  const toggleCollapseShelf = (status: PersonalStatus) => {
    setCollapsedShelves((prev) => {
      const next = { ...prev, [status]: !prev[status] };
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const activeRefineCount =
    (formatFilter !== "all" ? 1 : 0) +
    (!hidePersonalFilter && personalFilter !== "all" ? 1 : 0) +
    (releaseFilter !== "all" ? 1 : 0) +
    (genreFilter !== "all" ? 1 : 0);

  const canGroup = activeSection === "library" && personalFilter === "all";
  const showGrouped = canGroup && groupByShelf;
  const gridClass = gridDensity === "compact" ? POSTER_GRID_COMPACT : POSTER_GRID;

  // Pick a clear center of focus whenever viewing >= 2 titles
  const focusEntry = useMemo(() => {
    if (entries.length < 2) return null;
    const inProgress = entries
      .filter((e) => e.personalStatus === "in_progress")
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    if (inProgress[0]) return inProgress[0];
    return entries[0];
  }, [entries]);

  const renderGrid = (list: LibraryEntry[], showSubline: boolean) => (
    <div className={gridClass}>
      {list.map((entry) => (
        <PosterCard
          key={entry.id}
          entry={entry}
          onOpenDetail={onOpenDetail}
          onIncrement={onIncrement}
          showStatusSubline={showSubline}
          compact={gridDensity === "compact"}
        />
      ))}
    </div>
  );

  const renderList = (list: LibraryEntry[], showStatusDot: boolean) => (
    <div className="av-tactile-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)]">
      {list.map((entry) => {
        const meta = CONTENT_TYPES[entry.contentType];
        const display = getDisplayProgress(entry);
        const seasonCount = entry.seasons?.length ?? 0;
        const ratio =
          display.total && display.total > 0
            ? Math.min(1, Math.max(0, display.current / display.total))
            : 0;
        const hasKnownPercent = Boolean(display.total && display.total > 0);
        const showBar =
          (entry.personalStatus === "in_progress" || entry.personalStatus === "on_hold") &&
          display.current > 0;
        const fill = hasKnownPercent ? Math.max(0.05, ratio) : 0.35;

        return (
          <div
            key={entry.id}
            style={coverVars(entry.accentColor)}
            onPointerEnter={() => prefetchImage(entry.bannerImage)}
            onFocus={() => prefetchImage(entry.bannerImage)}
            className="group flex flex-col gap-2.5 px-3.5 py-2.5 transition-colors duration-150 hover:bg-[var(--bg-elevated)] sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-3"
          >
            <button
              type="button"
              onClick={() => onOpenDetail(entry)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
            >
              <div className="h-12 w-9 shrink-0 overflow-hidden rounded-[var(--r-sm)] bg-[var(--bg-elevated)] ring-1 ring-[var(--border-subtle)] sm:h-14 sm:w-10">
                {entry.coverImage ? (
                  <img src={entry.coverImage} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="font-display flex h-full w-full items-center justify-center text-[14px] font-semibold text-[var(--ink-secondary)]">
                    {entry.title.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="truncate text-[14px] font-semibold text-[var(--ink-primary)] sm:text-[14.5px]">
                  {entry.title}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[var(--ink-secondary)]">
                  <span>
                    {meta.label}
                    {seasonCount > 1
                      ? ` · ${seasonCount} ${entry.contentType === "anime" ? "seasons" : "parts"}`
                      : ""}
                  </span>
                  {showStatusDot && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-[1px]"
                        style={{ background: getStatusVar(entry.personalStatus, entry.contentType) }}
                      />
                      {getShortStatusLabel(entry.personalStatus, entry.contentType)}
                    </span>
                  )}
                  <span className="hidden text-[var(--ink-muted)] lg:inline">
                    {formatRelativeDate(entry.updatedAt)}
                  </span>
                </div>
              </div>
            </button>

            <div className="flex items-center justify-between gap-3 sm:justify-end sm:gap-4">
              <div className="min-w-0 flex-1 space-y-1.5 sm:w-36 sm:flex-none">
                <div className="num flex items-center justify-between text-[12px] sm:text-[12.5px]">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {seasonCount > 1 && display.seasonIndex
                      ? `${entry.contentType === "anime" ? "S" : "P"}${display.seasonIndex} · `
                      : ""}
                    {meta.unitLabel} {display.current}
                    {display.total ? `/${display.total}` : ""}
                  </span>
                  {entry.rating ? (
                    <span className="text-[var(--ink-muted)]">{formatRating(entry.rating)}/10</span>
                  ) : null}
                </div>
                {showBar && (
                  <div className="av-recessed h-1.5 w-full overflow-hidden rounded-[2px]">
                    <div className="av-fill-neutral" style={{ transform: `scaleX(${fill})` }} />
                  </div>
                )}
              </div>

              {!display.atMax && entry.personalStatus !== "completed" ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-8 rounded-[var(--r-sm)] px-2.5"
                  onClick={() => onIncrement(entry)}
                  aria-label={`Mark next ${meta.unitFull.slice(0, -1).toLowerCase()} done for ${entry.title}`}
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  <span className="num">1</span>
                </Button>
              ) : (
                <span className="w-[50px] shrink-0" aria-hidden="true" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderFocusAnchor = () => {
    if (!focusEntry) return null;
    const meta = CONTENT_TYPES[focusEntry.contentType];
    const display = getDisplayProgress(focusEntry);
    const noun = getUnitNoun(focusEntry.contentType);
    const ratio =
      display.total && display.total > 0
        ? Math.min(1, Math.max(0, display.current / display.total))
        : getProgressRatio(focusEntry);

    return (
      <div
        style={coverVars(focusEntry.accentColor)}
        className="cover-tone av-tactile-card relative overflow-hidden rounded-[var(--r-xl)] p-3.5 sm:p-5"
      >
        <div aria-hidden="true" className="av-grain pointer-events-none absolute inset-0" />
        <div className="relative flex items-center gap-3.5 sm:gap-5">
          <button
            type="button"
            onClick={() => onOpenDetail(focusEntry)}
            aria-label={`Inspect ${focusEntry.title}`}
            className="av-tactile-card aspect-[2/3] w-[68px] shrink-0 cursor-pointer overflow-hidden rounded-[var(--r-md)] sm:w-[88px]"
          >
            {focusEntry.coverImage ? (
              <img
                src={focusEntry.coverImage}
                alt={focusEntry.title}
                className="av-poster-img h-full w-full object-cover"
              />
            ) : (
              <div className="font-display flex h-full w-full items-center justify-center bg-[var(--bg-elevated)] text-[20px] font-semibold">
                {focusEntry.title.slice(0, 1).toUpperCase()}
              </div>
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-2 sm:space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-editorial text-[14.5px] italic text-[var(--ink-secondary)] sm:text-[15.5px]">
                  In focus
                </span>
                <Badge variant="secondary">{meta.label}</Badge>
              </div>
              {focusEntry.rating ? (
                <span className="num text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {formatRating(focusEntry.rating)}/10
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => onOpenDetail(focusEntry)}
              className="block w-full cursor-pointer text-left"
            >
              <h2 className="font-display truncate text-[17.5px] font-semibold leading-tight tracking-[-0.025em] text-[var(--ink-primary)] hover:underline sm:text-[22px]">
                {focusEntry.title}
              </h2>
            </button>

            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              <div className="min-w-[130px] flex-1 space-y-1">
                <div className="num flex items-baseline justify-between text-[12px] text-[var(--ink-secondary)]">
                  <span>
                    <strong className="font-semibold text-[var(--ink-primary)]">{display.current}</strong>
                    {display.total ? ` / ${display.total} ${noun}s` : ` ${noun}s logged`}
                  </span>
                </div>
                <div className="av-recessed h-1.5 w-full overflow-hidden rounded-[2px]">
                  <div
                    className="av-fill"
                    style={{
                      transform: `scaleX(${
                        display.total && display.total > 0
                          ? Math.max(display.current > 0 ? 0.04 : 0, ratio)
                          : display.current > 0
                            ? 0.35
                            : 0
                      })`,
                    }}
                  />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {!display.atMax && focusEntry.personalStatus !== "completed" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onIncrement(focusEntry)}
                    className="h-8 px-3"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                    <span>1</span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onOpenDetail(focusEntry)}
                  className="h-8 px-2.5"
                >
                  <span>Open</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderFlatContent = () => {
    const visible = entries.slice(0, flatLimit);
    const remaining = entries.length - visible.length;
    return (
      <div className="space-y-5">
        {viewMode === "grid"
          ? renderGrid(visible, activeSection === "library")
          : renderList(visible, activeSection === "library")}
        {remaining > 0 && (
          <div className="flex justify-center pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFlatLimit((prev) => prev + FLAT_PAGE_SIZE)}
              className="w-full sm:w-auto"
            >
              Show {Math.min(FLAT_PAGE_SIZE, remaining)} more ({remaining} remaining)
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-5 sm:space-y-6">
      {/* Unified Clean Header + Consolidated Controls */}
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-baseline gap-2.5">
            <h1 className="font-display truncate text-[clamp(1.65rem,3.6vw,2.45rem)] font-bold leading-none tracking-[-0.04em]">
              {heading}
            </h1>
            <span className="num text-[13.5px] font-medium text-[var(--ink-muted)]" aria-live="polite">
              {entries.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-9 px-3"
                  data-testid="filter-menu-btn"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Refine</span>
                  {activeRefineCount > 0 && (
                    <span className="num inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-[var(--r-sm)] bg-[var(--action)] px-1 text-[10.5px] font-semibold text-[var(--action-fg)]">
                      {activeRefineCount}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
                    Format
                  </label>
                  <div className="av-recessed grid grid-cols-4 gap-0.5 rounded-[var(--r-md)] p-1">
                    {FORMAT_TABS.map((tab) => {
                      const active = formatFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => onChangeFormatFilter(tab.id)}
                          className={cn(
                            "h-7.5 cursor-pointer rounded-[var(--r-sm)] text-[12px] font-medium transition-all",
                            active
                              ? "av-keycap text-[var(--ink-primary)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          )}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
                    Sort by
                  </label>
                  <Select value={sortBy} onValueChange={(val) => onChangeSortBy(val as SortKey)}>
                    <SelectTrigger aria-label="Sort titles">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="updated">Recently updated</SelectItem>
                      <SelectItem value="title">Title, A to Z</SelectItem>
                      <SelectItem value="rating">Rating, high to low</SelectItem>
                      <SelectItem value="progress">Progress</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {!hidePersonalFilter && (
                  <div className="space-y-1.5">
                    <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
                      Shelf
                    </label>
                    <Select
                      value={personalFilter}
                      onValueChange={(v) => onChangePersonalFilter(v as PersonalStatus | "all")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All shelves</SelectItem>
                        {(Object.keys(PERSONAL_STATUS_META) as PersonalStatus[]).map((status) => (
                          <SelectItem key={status} value={status}>
                            {PERSONAL_STATUS_META[status].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {availableGenres.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
                      Genre
                    </label>
                    <Select value={genreFilter} onValueChange={onChangeGenreFilter}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All genres</SelectItem>
                        {availableGenres.map((genre) => (
                          <SelectItem key={genre} value={genre}>
                            {genre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
                    Release status
                  </label>
                  <Select
                    value={releaseFilter}
                    onValueChange={(v) => onChangeReleaseFilter(v as ReleaseStatus | "all")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any release status</SelectItem>
                      {(Object.keys(RELEASE_STATUS_META) as ReleaseStatus[]).map((status) => (
                        <SelectItem key={status} value={status}>
                          {RELEASE_STATUS_META[status].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                      Grid density
                    </span>
                    <div className="av-recessed inline-flex rounded-[var(--r-md)] p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeViewMode("grid");
                          onChangeGridDensity("comfortable");
                        }}
                        className={cn(
                          "inline-flex h-7 items-center gap-1 rounded-[var(--r-sm)] px-2 text-[11.5px] font-medium cursor-pointer",
                          gridDensity === "comfortable"
                            ? "av-keycap text-[var(--ink-primary)]"
                            : "text-[var(--ink-muted)]"
                        )}
                      >
                        <LayoutGrid className="h-3 w-3" />
                        <span>Normal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeViewMode("grid");
                          onChangeGridDensity("compact");
                        }}
                        className={cn(
                          "inline-flex h-7 items-center gap-1 rounded-[var(--r-sm)] px-2 text-[11.5px] font-medium cursor-pointer",
                          gridDensity === "compact"
                            ? "av-keycap text-[var(--ink-primary)]"
                            : "text-[var(--ink-muted)]"
                        )}
                      >
                        <Grid3x3 className="h-3 w-3" />
                        <span>Dense</span>
                      </button>
                    </div>
                  </div>

                  {canGroup && (
                    <button
                      type="button"
                      onClick={() => onChangeGroupByShelf(!groupByShelf)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-[var(--r-sm)] px-1 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5" />
                        <span>Group by shelf</span>
                      </span>
                      <span className="num text-[11.5px] text-[var(--ink-primary)]">
                        {groupByShelf ? "On" : "Off"}
                      </span>
                    </button>
                  )}
                </div>

                {hasActiveFilters && (
                  <Button variant="ghost" size="sm" className="w-full justify-start" onClick={onResetFilters}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset filters</span>
                  </Button>
                )}
              </PopoverContent>
            </Popover>

            <div
              className="av-recessed inline-flex rounded-[var(--r-md)] p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode("grid")}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                className={cn(
                  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--r-sm)] transition-colors",
                  viewMode === "grid"
                    ? "av-keycap text-[var(--ink-primary)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                className={cn(
                  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--r-sm)] transition-colors",
                  viewMode === "list"
                    ? "av-keycap text-[var(--ink-primary)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Balanced recessed shelf dock: 2 full-width rows on small screens, single dock on sm+ */}
        {activeSection && counts && onSelectSection && (() => {
          const renderShelfButton = (tab: (typeof SHELF_TABS)[number]) => {
            const active = activeSection === tab.id;
            const count = counts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 flex-auto shrink-0 cursor-pointer items-center justify-center gap-1 rounded-[var(--r-sm)] px-2 text-[12px] font-medium transition-[background-color,color,box-shadow] sm:flex-none sm:gap-1.5 sm:px-3.5 sm:text-[13px]",
                  active
                    ? "av-keycap font-semibold text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                )}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      "num text-[11px]",
                      active ? "text-[var(--ink-secondary)]" : "text-[var(--ink-muted)]"
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          };

          return (
            <nav
              className="av-recessed flex w-full flex-col gap-1 rounded-[var(--r-lg)] p-1 sm:inline-flex sm:w-fit sm:flex-row sm:flex-wrap sm:items-center sm:gap-0.5"
              aria-label="Shelves"
            >
              <div className="flex w-full items-center gap-1 sm:contents">
                {SHELF_TABS.slice(0, 4).map(renderShelfButton)}
              </div>
              <div className="flex w-full items-center gap-1 sm:contents">
                {SHELF_TABS.slice(4).map(renderShelfButton)}
              </div>
            </nav>
          );
        })()}
      </div>

      {activeRefineCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {formatFilter !== "all" && (
            <FilterChip
              label={CONTENT_TYPES[formatFilter].label}
              onRemove={() => onChangeFormatFilter("all")}
            />
          )}
          {!hidePersonalFilter && personalFilter !== "all" && (
            <FilterChip
              label={PERSONAL_STATUS_META[personalFilter].label}
              onRemove={() => onChangePersonalFilter("all")}
            />
          )}
          {genreFilter !== "all" && (
            <FilterChip label={genreFilter} onRemove={() => onChangeGenreFilter("all")} />
          )}
          {releaseFilter !== "all" && (
            <FilterChip
              label={RELEASE_STATUS_META[releaseFilter].label}
              onRemove={() => onChangeReleaseFilter("all")}
            />
          )}
        </div>
      )}

      {entries.length === 0 ? (
        <div className="av-recessed flex flex-col items-center justify-center rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-6 py-16 text-center">
          <span className="av-keycap mb-4 inline-flex h-12 w-12 items-center justify-center rounded-[var(--r-md)] text-[var(--ink-secondary)]">
            <SearchX className="h-5 w-5" />
          </span>
          <h2 className="font-display text-[20px] font-semibold">
            {hasActiveFilters ? "No titles match" : "This shelf is empty"}
          </h2>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            {hasActiveFilters
              ? "Clear a filter or the search to see more of your library."
              : "Add an anime, manga or manhwa and it will show up here."}
          </p>
          <div className="mt-5">
            {hasActiveFilters ? (
              <Button variant="secondary" onClick={onResetFilters}>
                <RotateCcw className="h-4 w-4" />
                <span>Reset filters</span>
              </Button>
            ) : (
              <Button onClick={onOpenAdd}>
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                <span>Add title</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Center of Focus Spotlight Anchor */}
          {renderFocusAnchor()}

          {showGrouped ? (
            <div key={`grouped-${viewMode}-${gridDensity}`} className="av-screen-enter space-y-6">
              {SHELF_GROUPS.map((group) => {
                const groupEntries = entries.filter((e) => e.personalStatus === group.status);
                if (groupEntries.length === 0) return null;
                const collapsed = Boolean(collapsedShelves[group.status]);
                const expanded = Boolean(expandedGroups[group.status]);
                const visibleGroup = expanded
                  ? groupEntries
                  : groupEntries.slice(0, SHELF_PREVIEW_LIMIT);
                const hasOverflow = groupEntries.length > SHELF_PREVIEW_LIMIT;

                return (
                  <section
                    key={group.status}
                    className="space-y-3 border-t border-[var(--border-subtle)] pt-5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCollapseShelf(group.status)}
                      aria-expanded={!collapsed}
                      className="group flex w-full cursor-pointer items-center gap-2 text-left"
                    >
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--r-sm)] text-[var(--ink-muted)] transition-colors group-hover:bg-[var(--bg-elevated)] group-hover:text-[var(--ink-primary)]">
                        {collapsed ? (
                          <ChevronRight className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span className="font-display truncate text-[17px] font-semibold text-[var(--ink-primary)] sm:text-[18px]">
                        {group.label}
                      </span>
                      <span className="num text-[13px] text-[var(--ink-muted)]">
                        {groupEntries.length}
                      </span>
                    </button>

                    {!collapsed &&
                      (viewMode === "grid" ? (
                        expanded ? (
                          renderGrid(visibleGroup, false)
                        ) : (
                          <div className="scrollbar-none -mx-3.5 flex snap-x snap-proximity gap-3 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-x-4 sm:gap-y-6 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
                            {visibleGroup.map((entry) => (
                              <div key={entry.id} className="w-[112px] shrink-0 snap-start sm:w-auto">
                                <PosterCard
                                  entry={entry}
                                  onOpenDetail={onOpenDetail}
                                  onIncrement={onIncrement}
                                  showStatusSubline={false}
                                  compact={gridDensity === "compact"}
                                />
                              </div>
                            ))}
                            {hasOverflow && (
                              <div className="w-[112px] shrink-0 snap-start sm:w-auto">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onSelectSection && group.status !== "in_progress") {
                                      onSelectSection(group.navId);
                                    } else {
                                      setExpandedGroups((prev) => ({ ...prev, [group.status]: true }));
                                    }
                                  }}
                                  className="group flex w-full cursor-pointer flex-col gap-2 text-left sm:gap-2.5"
                                  aria-label={`See all ${groupEntries.length} in ${group.label}`}
                                >
                                  <div className="av-recessed flex aspect-[2/3] w-full flex-col items-center justify-center gap-2 rounded-[var(--r-md)] border border-dashed border-[var(--border-strong)] p-3 text-center transition-all group-hover:border-[var(--ink-primary)] group-hover:bg-[var(--bg-elevated)]">
                                    <span className="av-keycap inline-flex h-8 w-8 items-center justify-center rounded-[var(--r-sm)] text-[var(--ink-primary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:h-9 sm:w-9">
                                      <ArrowUpRight className="h-4 w-4" />
                                    </span>
                                    <div className="space-y-0.5">
                                      <div className="font-display text-[13.5px] font-semibold leading-tight text-[var(--ink-primary)] sm:text-[15px]">
                                        See all
                                      </div>
                                      <div className="num text-[11px] text-[var(--ink-muted)] sm:text-[12px]">
                                        +{groupEntries.length - SHELF_PREVIEW_LIMIT} more
                                      </div>
                                    </div>
                                  </div>
                                  <div className="min-w-0 px-0.5 text-[11px] text-[var(--ink-muted)] sm:text-[12.5px]">
                                    {groupEntries.length} total
                                  </div>
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      ) : (
                        <div className="space-y-3">
                          {renderList(visibleGroup, false)}
                          {hasOverflow && !expanded && (
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectSection && group.status !== "in_progress") {
                                  onSelectSection(group.navId);
                                } else {
                                  setExpandedGroups((prev) => ({ ...prev, [group.status]: true }));
                                }
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--r-sm)] px-2 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
                            >
                              <span>See all {groupEntries.length}</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                  </section>
                );
              })}
            </div>
          ) : (
            <div key={`flat-${viewMode}-${gridDensity}`} className="av-screen-enter">
              {renderFlatContent()}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

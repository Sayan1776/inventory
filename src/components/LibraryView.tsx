import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Filter,
  Grid3x3,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  SearchX,
  X,
} from "lucide-react";
import { POSTER_GRID, POSTER_GRID_COMPACT, PosterCard } from "@/components/PosterCard";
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
  getShortStatusLabel,
  getStatusVar,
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

const SHELF_TABS: Array<{ id: NavSection; label: string; color?: string }> = [
  { id: "library", label: "All" },
  { id: "watching", label: "Watching", color: "var(--st-watching)" },
  { id: "reading", label: "Reading", color: "var(--st-reading)" },
  { id: "planned", label: "Planned", color: "var(--st-planned)" },
  { id: "on_hold", label: "On hold", color: "var(--st-on_hold)" },
  { id: "completed", label: "Completed", color: "var(--st-completed)" },
  { id: "dropped", label: "Dropped", color: "var(--st-dropped)" },
];

const SHELF_GROUPS: Array<{ status: PersonalStatus; label: string; color: string }> = [
  { status: "in_progress", label: "Watching & Reading", color: "var(--st-watching)" },
  { status: "planned", label: "Planned", color: "var(--st-planned)" },
  { status: "on_hold", label: "On hold", color: "var(--st-on_hold)" },
  { status: "completed", label: "Completed", color: "var(--st-completed)" },
  { status: "dropped", label: "Dropped", color: "var(--st-dropped)" },
];

const COLLAPSED_STORAGE_KEY = "anivault.collapsedShelves.v1";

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
      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-3 pr-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
    >
      {label}
      <X className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
    </button>
  );
}

export function LibraryView({
  heading,
  subheading,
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

  const activeMenuFilterCount =
    (!hidePersonalFilter && personalFilter !== "all" ? 1 : 0) +
    (releaseFilter !== "all" ? 1 : 0) +
    (genreFilter !== "all" ? 1 : 0);

  const canGroup = activeSection === "library" && personalFilter === "all";
  const showGrouped = canGroup && groupByShelf;
  const gridClass = gridDensity === "compact" ? POSTER_GRID_COMPACT : POSTER_GRID;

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
    <div className="space-y-1.5">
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
            className="group flex flex-col gap-3 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] sm:flex-row sm:items-center sm:gap-4"
          >
            <button
              type="button"
              onClick={() => onOpenDetail(entry)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left"
            >
              <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[8px] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                {entry.coverImage ? (
                  <img src={entry.coverImage} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="font-display flex h-full w-full items-center justify-center text-[15px] font-semibold text-[var(--ink-secondary)]">
                    {entry.title.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="truncate text-[14.5px] font-semibold text-[var(--ink-primary)]">
                  {entry.title}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] text-[var(--ink-secondary)]">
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
                        className="h-1.5 w-1.5 rounded-full"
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

            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <div className="w-36 space-y-1.5">
                <div className="num flex items-center justify-between text-[12.5px]">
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
                  <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--bg-interactive)]">
                    <div className="av-fill-neutral" style={{ transform: `scaleX(${fill})` }} />
                  </div>
                )}
              </div>

              {!display.atMax && entry.personalStatus !== "completed" ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-8 rounded-full px-2.5"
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

  return (
    <section className="space-y-6">
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2rem,4.2vw,2.85rem)] font-semibold leading-none tracking-[-0.04em] head-balance">
            {heading}
          </h1>
          <p className="mt-2 text-[14.5px] text-[var(--ink-secondary)]">{subheading}</p>
        </div>
        <div className="num shrink-0 pb-1 text-[14px] text-[var(--ink-muted)]" aria-live="polite">
          {entries.length} {entries.length === 1 ? "title" : "titles"}
        </div>
      </header>

      {activeSection && counts && onSelectSection && (
        <div
          className="scrollbar-none -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0"
          role="navigation"
          aria-label="Shelves"
        >
          {SHELF_TABS.map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={cn(
                  "inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors",
                  active
                    ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                    : "border-transparent bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                )}
              >
                {tab.color && (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ background: tab.color }}
                  />
                )}
                <span>{tab.label}</span>
                <span className="num text-[12px] text-[var(--ink-muted)]">{counts[tab.id]}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            className="scrollbar-none inline-flex max-w-full overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
            role="tablist"
            aria-label="Filter by format"
          >
            {FORMAT_TABS.map((tab) => {
              const active = formatFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeFormatFilter(tab.id)}
                  className={cn(
                    "h-8 shrink-0 cursor-pointer rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150 sm:px-4",
                    active
                      ? "bg-[var(--action)] text-[var(--action-fg)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="min-w-[140px] flex-1 sm:w-[176px] sm:flex-none">
              <Select value={sortBy} onValueChange={(val) => onChangeSortBy(val as SortKey)}>
                <SelectTrigger aria-label="Sort titles" className="h-10 rounded-full pl-4">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Recently updated</SelectItem>
                  <SelectItem value="title">Title, A to Z</SelectItem>
                  <SelectItem value="rating">Rating, high to low</SelectItem>
                  <SelectItem value="progress">Progress</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="secondary" className="rounded-full" data-testid="filter-menu-btn">
                  <Filter className="h-4 w-4" />
                  <span>Filter</span>
                  {activeMenuFilterCount > 0 && (
                    <span className="num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--action)] px-1.5 text-[12px] font-semibold text-[var(--action-fg)]">
                      {activeMenuFilterCount}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="space-y-4">
                {!hidePersonalFilter && (
                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">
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
                    <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">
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
                  <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">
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

                {hasActiveFilters && (
                  <Button variant="ghost" size="sm" className="w-full justify-start" onClick={onResetFilters}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset filters</span>
                  </Button>
                )}
              </PopoverContent>
            </Popover>

            {canGroup && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() => onChangeGroupByShelf(!groupByShelf)}
                aria-label={groupByShelf ? "Switch to flat grid" : "Group by shelf"}
                aria-pressed={groupByShelf}
                title={groupByShelf ? "Grouped by shelf" : "Flat layout"}
                className={cn(
                  "rounded-full",
                  groupByShelf && "border-[var(--border-strong)] bg-[var(--bg-interactive)]"
                )}
              >
                <Layers className="h-4 w-4" />
              </Button>
            )}

            <div
              className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="View layout"
            >
              {(
                [
                  {
                    key: "comfortable",
                    label: "Comfortable grid",
                    active: viewMode === "grid" && gridDensity === "comfortable",
                    onClick: () => {
                      onChangeViewMode("grid");
                      onChangeGridDensity("comfortable");
                    },
                    Icon: LayoutGrid,
                  },
                  {
                    key: "compact",
                    label: "Compact grid",
                    active: viewMode === "grid" && gridDensity === "compact",
                    onClick: () => {
                      onChangeViewMode("grid");
                      onChangeGridDensity("compact");
                    },
                    Icon: Grid3x3,
                  },
                  {
                    key: "list",
                    label: "List view",
                    active: viewMode === "list",
                    onClick: () => onChangeViewMode("list"),
                    Icon: List,
                  },
                ] as const
              ).map(({ key, label, active, onClick, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={onClick}
                  aria-label={label}
                  aria-pressed={active}
                  title={label}
                  className={cn(
                    "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors",
                    active
                      ? "bg-[var(--bg-interactive)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {activeMenuFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {!hidePersonalFilter && personalFilter !== "all" && (
              <FilterChip
                label={PERSONAL_STATUS_META[personalFilter].label}
                onRemove={() => onChangePersonalFilter("all")}
              />
            )}
            {genreFilter !== "all" && (
              <FilterChip
                label={genreFilter}
                onRemove={() => onChangeGenreFilter("all")}
              />
            )}
            {releaseFilter !== "all" && (
              <FilterChip
                label={RELEASE_STATUS_META[releaseFilter].label}
                onRemove={() => onChangeReleaseFilter("all")}
              />
            )}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[var(--r-xl)] border border-dashed border-[var(--border-strong)] px-6 py-20 text-center">
          <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
            <SearchX className="h-6 w-6" />
          </span>
          <h2 className="font-display text-[22px] font-semibold">
            {hasActiveFilters ? "No titles match" : "This shelf is empty"}
          </h2>
          <p className="mt-1.5 max-w-sm text-[14px] leading-relaxed text-[var(--ink-secondary)]">
            {hasActiveFilters
              ? "Clear a filter or the search to see more of your library."
              : "Add an anime, manga or manhwa and it will show up here."}
          </p>
          <div className="mt-6">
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
      ) : showGrouped ? (
        <div key={`grouped-${viewMode}-${gridDensity}`} className="av-screen-enter space-y-8">
          {SHELF_GROUPS.map((group) => {
            const groupEntries = entries.filter((e) => e.personalStatus === group.status);
            if (groupEntries.length === 0) return null;
            const collapsed = Boolean(collapsedShelves[group.status]);
            return (
              <section key={group.status} className="space-y-4">
                <button
                  type="button"
                  onClick={() => toggleCollapseShelf(group.status)}
                  aria-expanded={!collapsed}
                  className="group flex w-full cursor-pointer items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2.5 text-left"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: group.color }}
                    />
                    <span className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
                      {group.label}
                    </span>
                    <span className="num text-[14px] text-[var(--ink-muted)]">
                      {groupEntries.length}
                    </span>
                  </span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors group-hover:bg-[var(--bg-elevated)] group-hover:text-[var(--ink-primary)]">
                    {collapsed ? (
                      <ChevronRight className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {!collapsed &&
                  (viewMode === "grid"
                    ? renderGrid(groupEntries, false)
                    : renderList(groupEntries, false))}
              </section>
            );
          })}
        </div>
      ) : viewMode === "grid" ? (
        <div key={`grid-${gridDensity}`} className="av-screen-enter">
          {renderGrid(entries, activeSection === "library")}
        </div>
      ) : (
        <div key="list" className="av-screen-enter">
          {renderList(entries, activeSection === "library")}
        </div>
      )}
    </section>
  );
}

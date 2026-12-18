import { Filter, LayoutGrid, List, Plus, RotateCcw, SearchX, X } from "lucide-react";
import { POSTER_GRID, PosterCard } from "@/components/PosterCard";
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
  formatRelativeDate,
  getDisplayProgress,
  getShortStatusLabel,
  getStatusVar,
  getReleaseLabel,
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
  sortBy: SortKey;
  onChangeSortBy: (value: SortKey) => void;
  viewMode: ViewMode;
  onChangeViewMode: (value: ViewMode) => void;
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
  sortBy,
  onChangeSortBy,
  viewMode,
  onChangeViewMode,
  hidePersonalFilter = false,
  onResetFilters,
  hasActiveFilters,
  onOpenDetail,
  onIncrement,
  onOpenAdd,
}: LibraryViewProps) {
  const activeMenuFilterCount =
    (!hidePersonalFilter && personalFilter !== "all" ? 1 : 0) + (releaseFilter !== "all" ? 1 : 0);

  return (
    <section className="space-y-7">
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.1rem,4.4vw,3rem)] font-semibold leading-none tracking-[-0.04em] head-balance">
            {heading}
          </h1>
          <p className="mt-2.5 text-[15px] text-[var(--ink-secondary)]">{subheading}</p>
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
                  "inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors",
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
                <span className="num text-[12.5px] text-[var(--ink-muted)]">{counts[tab.id]}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                    "h-8 shrink-0 cursor-pointer rounded-full px-3.5 text-[13.5px] font-medium transition-colors duration-150 sm:px-4",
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
            <div className="min-w-[150px] flex-1 sm:w-[190px] sm:flex-none">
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

            <div
              className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="View layout"
            >
              {(
                [
                  { mode: "grid" as ViewMode, label: "Grid view", Icon: LayoutGrid },
                  { mode: "list" as ViewMode, label: "List view", Icon: List },
                ]
              ).map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeViewMode(mode)}
                  aria-label={label}
                  aria-pressed={viewMode === mode}
                  className={cn(
                    "inline-flex h-8 w-9 cursor-pointer items-center justify-center rounded-full transition-colors",
                    viewMode === mode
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

        {(activeMenuFilterCount > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {!hidePersonalFilter && personalFilter !== "all" && (
              <FilterChip
                label={PERSONAL_STATUS_META[personalFilter].label}
                onRemove={() => onChangePersonalFilter("all")}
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
      ) : viewMode === "grid" ? (
        <div key="grid" className={cn("av-screen-enter", POSTER_GRID)}>
          {entries.map((entry) => (
            <PosterCard
              key={entry.id}
              entry={entry}
              onOpenDetail={onOpenDetail}
              onIncrement={onIncrement}
              showStatusSubline
            />
          ))}
        </div>
      ) : (
        <div key="list" className="av-screen-enter space-y-2">
          {entries.map((entry) => {
            const meta = CONTENT_TYPES[entry.contentType];
            const display = getDisplayProgress(entry);
            const seasonCount = entry.seasons?.length ?? 0;
            const ratio =
              display.total && display.total > 0
                ? Math.min(1, Math.max(0, display.current / display.total))
                : 0;
            const percent =
              display.total && display.total > 0 ? Math.round(ratio * 100) : null;
            const atMax = display.atMax;
            const fill =
              percent !== null
                ? Math.max(display.current > 0 ? 0.04 : 0, ratio)
                : display.current > 0
                  ? 0.4
                  : 0;

            return (
              <div
                key={entry.id}
                style={coverVars(entry.accentColor)}
                onPointerEnter={() => prefetchImage(entry.bannerImage)}
                onFocus={() => prefetchImage(entry.bannerImage)}
                className="cover-tone group flex flex-col gap-3 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] sm:flex-row sm:items-center sm:gap-5"
              >
                <button
                  type="button"
                  onClick={() => onOpenDetail(entry)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 text-left"
                >
                  <div className="h-[72px] w-12 shrink-0 overflow-hidden rounded-[10px] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                    {entry.coverImage ? (
                      <img src={entry.coverImage} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="font-display flex h-full w-full items-center justify-center text-[16px] font-semibold text-[var(--ink-secondary)]">
                        {entry.title.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="truncate text-[15px] font-semibold text-[var(--ink-primary)]">
                      {entry.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--ink-secondary)]">
                      <span>
                        {meta.label}
                        {seasonCount > 1
                          ? ` · ${seasonCount} ${entry.contentType === "anime" ? "seasons" : "parts"}`
                          : ""}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ background: getStatusVar(entry.personalStatus, entry.contentType) }}
                        />
                        {getShortStatusLabel(entry.personalStatus, entry.contentType)}
                      </span>
                      <span className="hidden text-[var(--ink-muted)] md:inline">
                        {getReleaseLabel(entry.releaseStatus, entry.contentType)}
                      </span>
                      <span className="hidden text-[var(--ink-muted)] lg:inline">
                        Updated {formatRelativeDate(entry.updatedAt)}
                      </span>
                      {entry.isSample && <span className="text-[var(--ink-muted)]">Sample</span>}
                    </div>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-5 sm:justify-end">
                  <div className="w-36 space-y-1.5">
                    <div className="num flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[var(--ink-primary)]">
                        {seasonCount > 1 && display.seasonIndex
                          ? `${entry.contentType === "anime" ? "S" : "P"}${display.seasonIndex} · `
                          : ""}
                        {meta.unitLabel} {display.current}
                        {display.total ? `/${display.total}` : ""}
                      </span>
                      {entry.rating ? (
                        <span className="text-[var(--ink-secondary)]">{entry.rating}/10</span>
                      ) : null}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-interactive)]">
                      <div className="av-fill" style={{ transform: `scaleX(${fill})` }} />
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                    disabled={atMax}
                    onClick={() => onIncrement(entry)}
                    aria-label={`Mark next ${meta.unitFull.slice(0, -1).toLowerCase()} done for ${entry.title}`}
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                    <span className="num">1</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

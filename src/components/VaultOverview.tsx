import { ArrowUpRight, CalendarDays, Plus } from "lucide-react";
import { ContinueHero } from "@/components/ContinueHero";
import { LibraryPulse } from "@/components/LibraryPulse";
import { PosterCard } from "@/components/PosterCard";
import { Button } from "@/components/ui/button";
import { coverVars } from "@/lib/colors";
import {
  CONTENT_TYPES,
  getDisplayProgress,
  type LibraryEntry,
  type NavSection,
  type PersonalStatus,
} from "@/types/library";

interface VaultOverviewProps {
  entries: LibraryEntry[];
  heroEntry: LibraryEntry | null;
  spotlightCandidates: LibraryEntry[];
  counts: Record<NavSection, number>;
  averageRating: number | null;
  droppingToday: Array<{ key: string; entry: LibraryEntry; subtitle: string }>;
  alsoInProgress: LibraryEntry[];
  pausedOrPlanned: LibraryEntry[];
  recentlyCompleted: LibraryEntry[];
  onSelectHero: (entry: LibraryEntry) => void;
  onSelectSection: (section: NavSection) => void;
  onGoLibraryShelf: (status: PersonalStatus) => void;
  onOpenSchedule: () => void;
  onOpenDetail: (entry: LibraryEntry) => void;
  onIncrement: (entry: LibraryEntry) => void;
  onAdd: () => void;
}

export function VaultOverview({
  entries,
  heroEntry,
  spotlightCandidates,
  counts,
  averageRating,
  droppingToday,
  alsoInProgress,
  pausedOrPlanned,
  recentlyCompleted,
  onSelectHero,
  onSelectSection,
  onGoLibraryShelf,
  onOpenSchedule,
  onOpenDetail,
  onIncrement,
  onAdd,
}: VaultOverviewProps) {
  const rotationIds = new Set(spotlightCandidates.slice(0, 5).map((e) => e.id));
  const extraInProgress = alsoInProgress.filter((e) => !rotationIds.has(e.id));
  const hasRightRail = entries.length > 0 || droppingToday.length > 0;
  const firstDrop = droppingToday[0] ?? null;

  return (
    <div className="space-y-6 sm:space-y-9">
      {/* Mobile / Tablet compact top bento bar (eliminates stacked boxes) */}
      {hasRightRail && (
        <div
          className={
            firstDrop
              ? "grid grid-cols-2 gap-2.5 xl:hidden"
              : "grid grid-cols-1 xl:hidden"
          }
        >
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectSection("library")}
              className="av-tactile-card group flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[var(--r-lg)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="num font-display text-[22px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink-primary)]">
                    {counts.library}
                  </span>
                  <span className="truncate text-[12px] text-[var(--ink-secondary)]">
                    {counts.library === 1 ? "title" : "titles"}
                  </span>
                </div>
                <div className="num mt-1 truncate text-[11px] font-medium text-[var(--ink-muted)]">
                  {averageRating !== null ? `Mean ${averageRating.toFixed(1)}` : "Vault library"}
                </div>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          )}

          {firstDrop && (
            <button
              type="button"
              onClick={() =>
                droppingToday.length === 1 ? onOpenDetail(firstDrop.entry) : onOpenSchedule()
              }
              className="av-tactile-card group flex min-w-0 cursor-pointer items-center gap-2.5 rounded-[var(--r-lg)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <div className="h-9 w-6.5 shrink-0 overflow-hidden rounded-[4px] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                {firstDrop.entry.coverImage ? (
                  <img src={firstDrop.entry.coverImage} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="font-display flex h-full w-full items-center justify-center text-[11px] font-semibold">
                    {firstDrop.entry.title.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold leading-tight text-[var(--ink-primary)]">
                  {droppingToday.length === 1 ? firstDrop.entry.title : `${droppingToday.length} airing today`}
                </div>
                <div className="num mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                  {firstDrop.subtitle}
                </div>
              </div>
            </button>
          )}
        </div>
      )}

      {/* Zone 1: Editorial Active Feature + Desktop Right Rail (Ledger + Today's Drops) */}
      <div
        className={
          hasRightRail
            ? "grid grid-cols-1 items-start gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_348px]"
            : "grid grid-cols-1"
        }
      >
        <ContinueHero
          heroEntry={heroEntry}
          candidates={spotlightCandidates}
          onSelectHero={onSelectHero}
          onLog={onIncrement}
          onOpenDetail={onOpenDetail}
          onAdd={onAdd}
        />

        {hasRightRail && (
          <div className="hidden xl:flex xl:flex-col xl:gap-4">
            {entries.length > 0 && (
              <LibraryPulse
                counts={counts}
                averageRating={averageRating}
                onSelect={onSelectSection}
              />
            )}

            {droppingToday.length > 0 && (
              <section aria-label="Dropping today" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
                    <h2 className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                      Dropping today
                    </h2>
                    <span className="num text-[12px] text-[var(--ink-muted)]">
                      {droppingToday.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSchedule}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--r-sm)] px-2 py-1 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
                  >
                    <span>Schedule</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="av-tactile-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)]">
                  {droppingToday.map(({ key, entry, subtitle }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onOpenDetail(entry)}
                      style={coverVars(entry.accentColor)}
                      className="cover-tone group flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)]"
                    >
                      <div className="h-13 w-9.5 shrink-0 overflow-hidden rounded-[var(--r-sm)] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                        {entry.coverImage ? (
                          <img src={entry.coverImage} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="font-display flex h-full w-full items-center justify-center text-[13px] font-semibold">
                            {entry.title.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-[14px] font-semibold text-[var(--ink-primary)]">
                          {entry.title}
                        </div>
                        <div className="num truncate text-[12px] font-medium text-[var(--ink-secondary)]">
                          {subtitle}
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--ink-primary)]" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Zone 2: Only show extra active titles NOT already in the Active rotation switcher */}
      {extraInProgress.length > 0 && (
        <section
          aria-label="More in rotation"
          className="space-y-3 border-t border-[var(--border-subtle)] pt-6 sm:space-y-3.5 sm:pt-8"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-[15px] italic text-[var(--ink-secondary)] sm:text-[16px]">
                Active
              </span>
              <h2 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[21px]">
                More in rotation
              </h2>
              <span className="num text-[12.5px] text-[var(--ink-muted)] sm:text-[13px]">
                {extraInProgress.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onGoLibraryShelf("in_progress")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--r-sm)] px-2 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
            >
              <span>Open shelf</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="av-tactile-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-xl)]">
            {extraInProgress.slice(0, 6).map((entry, idx) => {
              const meta = CONTENT_TYPES[entry.contentType];
              const display = getDisplayProgress(entry);

              return (
                <div
                  key={entry.id}
                  style={coverVars(entry.accentColor)}
                  className="cover-tone flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-elevated)] sm:gap-3.5 sm:px-4 sm:py-3"
                >
                  <span className="num hidden w-5 shrink-0 text-[11.5px] font-medium text-[var(--ink-muted)] sm:inline-block">
                    {String(idx + 1).padStart(2, "0")}
                  </span>

                  <button
                    type="button"
                    onClick={() => onOpenDetail(entry)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    <div className="h-13 w-9.5 shrink-0 overflow-hidden rounded-[var(--r-sm)] bg-[var(--bg-interactive)] ring-1 ring-[var(--border-subtle)]">
                      {entry.coverImage ? (
                        <img src={entry.coverImage} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="font-display flex h-full w-full items-center justify-center text-[13px] font-semibold">
                          {entry.title.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="truncate text-[14px] font-semibold text-[var(--ink-primary)] sm:text-[14.5px]">
                        {entry.title}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[var(--ink-secondary)]">
                        <span className="shrink-0">{meta.label}</span>
                        <span aria-hidden="true" className="text-[var(--ink-muted)]">·</span>
                        <span className="num shrink-0 font-medium text-[var(--ink-primary)]">
                          {meta.unitLabel} {display.current}
                          {display.total ? `/${display.total}` : ""}
                        </span>
                      </div>
                    </div>
                  </button>

                  {!display.atMax && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onIncrement(entry)}
                      aria-label={`Mark next ${meta.unitLabel} completed for ${entry.title}`}
                      className="h-8 shrink-0 px-2.5 sm:px-3"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                      <span className="num">1</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Zone 3: Horizontal Poster Strips on Mobile · Numbered Grids on Tablet/Desktop */}
      {pausedOrPlanned.length > 0 && (
        <section
          aria-label="Up next"
          className="space-y-3.5 border-t border-[var(--border-subtle)] pt-6 sm:space-y-4 sm:pt-8"
        >
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-[15px] italic text-[var(--ink-secondary)] sm:text-[16px]">
                Index
              </span>
              <h2 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[22px]">
                Up next
              </h2>
              <span className="num text-[12.5px] text-[var(--ink-muted)] sm:text-[13px]">
                {pausedOrPlanned.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectSection("planned")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--r-sm)] px-2 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
            >
              <span>See planned</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="scrollbar-none -mx-3.5 flex snap-x snap-proximity gap-3 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-4 xl:grid-cols-5">
            {pausedOrPlanned.slice(0, 10).map((entry, idx) => (
              <div key={entry.id} className="w-[112px] shrink-0 snap-start sm:w-auto">
                <PosterCard
                  entry={entry}
                  indexLabel={String(idx + 1).padStart(2, "0")}
                  onOpenDetail={onOpenDetail}
                  onIncrement={onIncrement}
                  showStatusSubline
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {recentlyCompleted.length > 0 && (
        <section
          aria-label="Recently finished"
          className="space-y-3.5 border-t border-[var(--border-subtle)] pt-6 sm:space-y-4 sm:pt-8"
        >
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-[15px] italic text-[var(--ink-secondary)] sm:text-[16px]">
                Archive
              </span>
              <h2 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[22px]">
                Recently finished
              </h2>
              <span className="num text-[12.5px] text-[var(--ink-muted)] sm:text-[13px]">{counts.completed}</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectSection("completed")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--r-sm)] px-2 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
            >
              <span>See completed</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="scrollbar-none -mx-3.5 flex snap-x snap-proximity gap-3 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-4 xl:grid-cols-5">
            {recentlyCompleted.slice(0, 10).map((entry, idx) => (
              <div key={entry.id} className="w-[112px] shrink-0 snap-start sm:w-auto">
                <PosterCard
                  entry={entry}
                  indexLabel={String(idx + 1).padStart(2, "0")}
                  onOpenDetail={onOpenDetail}
                  onIncrement={onIncrement}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

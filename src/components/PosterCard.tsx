import { memo, useState } from "react";
import { Plus } from "lucide-react";
import { coverVars } from "@/lib/colors";
import { cn, prefetchImage } from "@/lib/utils";
import {
  CONTENT_TYPES,
  getDisplayProgress,
  getProgressPercent,
  getProgressRatio,
  getStatusVar,
  type LibraryEntry,
} from "@/types/library";

interface PosterCardProps {
  entry: LibraryEntry;
  onOpenDetail: (entry: LibraryEntry) => void;
  onIncrement: (entry: LibraryEntry) => void;
  /** Optional editorial archive index prefix e.g. "01". */
  indexLabel?: string;
  /** Show a minimal shelf marker next to the subtitle (used where shelves are mixed). */
  showStatusSubline?: boolean;
  /** Compact density mode for large libraries. */
  compact?: boolean;
}

export const PosterCard = memo(function PosterCard({
  entry,
  onOpenDetail,
  onIncrement,
  indexLabel,
  showStatusSubline = false,
  compact = false,
}: PosterCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = CONTENT_TYPES[entry.contentType];
  const display = getDisplayProgress(entry);
  const seasonCount = entry.seasons?.length ?? 0;
  const seriesPercent = getProgressPercent(entry);
  const seriesRatio = getProgressRatio(entry);
  const activeRatio =
    display.total && display.total > 0
      ? Math.min(1, Math.max(0, display.current / display.total))
      : 0;
  const ratio = seriesPercent !== null ? seriesRatio : activeRatio;
  const hasKnownPercent = seriesPercent !== null || Boolean(display.total && display.total > 0);
  const showHairline =
    (entry.personalStatus === "in_progress" || entry.personalStatus === "on_hold") &&
    (display.current > 0 || entry.currentProgress > 0);
  const fillScale = hasKnownPercent ? Math.max(0.05, ratio) : 0.35;
  const showCover = entry.coverImage && !imgFailed;
  const statusVar = getStatusVar(entry.personalStatus, entry.contentType);
  const warmBanner = () => prefetchImage(entry.bannerImage);

  return (
    <article
      className={cn(
        "av-poster cover-tone group flex min-w-0 flex-col",
        compact ? "gap-2" : "gap-2.5"
      )}
      style={coverVars(entry.accentColor)}
      onPointerEnter={warmBanner}
      onFocus={warmBanner}
    >
      <div className="relative w-full">
        {seasonCount > 1 && (
          <div
            aria-hidden="true"
            className="mx-2 h-[3px] rounded-t-[2px] border-x border-t border-[var(--border-strong)] bg-[var(--bg-elevated)]"
          />
        )}

        <div className="av-tactile-card relative aspect-[2/3] w-full overflow-hidden rounded-[var(--r-md)] transition-colors duration-200 group-hover:border-[var(--border-strong)]">
          <button
            type="button"
            onClick={() => onOpenDetail(entry)}
            className="block h-full w-full cursor-pointer text-left"
            aria-label={`Open details for ${entry.title}`}
          >
            {showCover ? (
              <img
                src={entry.coverImage}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setImgFailed(true)}
                className="av-poster-img h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full flex-col justify-between p-3.5"
                style={{
                  background:
                    "color-mix(in oklab, var(--cover, var(--accent-default)) 22%, var(--bg-elevated))",
                }}
              >
                <span className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  {meta.label}
                </span>
                <span className="font-display line-clamp-4 text-[19px] font-semibold leading-[1.05] text-[var(--ink-primary)]">
                  {entry.title}
                </span>
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/50 to-transparent"
            />
          </button>

          {indexLabel && (
            <span className="num pointer-events-none absolute left-2 top-2 rounded-[var(--r-sm)] bg-[rgba(17,17,16,0.82)] px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wider text-[#EAE5DC] ring-1 ring-white/10">
              {indexLabel}
            </span>
          )}

          {!display.atMax && entry.personalStatus !== "completed" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIncrement(entry);
              }}
              aria-label={`Mark next ${meta.unitFull.slice(0, -1).toLowerCase()} completed for ${entry.title}`}
              data-testid={`quick-inc-${entry.id}`}
              className="av-keycap num absolute bottom-1.5 right-1.5 inline-flex h-6 min-w-6 cursor-pointer items-center justify-center gap-0.5 rounded-[var(--r-sm)] px-1 text-[11px] font-semibold text-[var(--ink-primary)] opacity-0 transition-[opacity,background-color] duration-150 hover:bg-[var(--bg-interactive)] focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 sm:bottom-2 sm:right-2 sm:h-7 sm:min-w-7 sm:px-1.5 sm:text-[12px]"
            >
              <Plus className="h-2.5 w-2.5 sm:h-3 sm:w-3" strokeWidth={2.5} />1
            </button>
          )}

          {showHairline && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[var(--bg-recessed)]/90"
            >
              <div className="av-fill-neutral" style={{ transform: `scaleX(${fillScale})` }} />
            </div>
          )}
        </div>
      </div>

      <div className="min-w-0 space-y-0.5 px-0.5">
        <h3
          className={cn(
            "truncate font-semibold leading-snug text-[var(--ink-primary)]",
            compact ? "text-[12px] sm:text-[13px]" : "text-[12.5px] sm:text-[14px]"
          )}
        >
          {entry.title}
        </h3>
        <div
          className={cn(
            "flex items-center justify-between gap-1.5 text-[var(--ink-muted)] sm:gap-2",
            compact ? "text-[10.5px] sm:text-[12px]" : "text-[11px] sm:text-[12.5px]"
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            {showStatusSubline && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-[1px]"
                style={{ background: statusVar }}
              />
            )}
            <span className="truncate">
              {seasonCount > 1
                ? `${meta.label} · ${seasonCount}${entry.contentType === "anime" ? "S" : "P"}`
                : meta.label}
            </span>
          </span>
          <span className="num shrink-0 text-[var(--ink-secondary)]">
            {meta.unitLabel} {display.current}
            {display.total ? `/${display.total}` : ""}
          </span>
        </div>
      </div>
    </article>
  );
});

/** Shared responsive grid for poster collections. */
export const POSTER_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-x-2.5 gap-y-5 sm:grid-cols-4 sm:gap-x-4 sm:gap-y-6 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5";

/** Compact density grid for larger libraries. */
export const POSTER_GRID_COMPACT =
  "grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-x-2 gap-y-4 sm:grid-cols-5 sm:gap-x-3.5 md:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6";

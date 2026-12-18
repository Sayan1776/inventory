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
  /** Show a minimal 6px shelf dot next to the subtitle (used where shelves are mixed). */
  showStatusSubline?: boolean;
  /** Compact density mode for large libraries. */
  compact?: boolean;
}

export const PosterCard = memo(function PosterCard({
  entry,
  onOpenDetail,
  onIncrement,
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
        {/* Subtle stacked edge indicator for multi-season entries without covering artwork */}
        {seasonCount > 1 && (
          <div
            aria-hidden="true"
            className="mx-2.5 h-[3px] rounded-t-full bg-[var(--border-strong)]"
          />
        )}

        <div className="relative aspect-[2/3] w-full rounded-[14px]">
          <div
            aria-hidden="true"
            className="av-poster-glow pointer-events-none absolute inset-0 rounded-[14px] opacity-0"
          />
          <div className="relative h-full w-full overflow-hidden rounded-[14px] bg-[var(--bg-elevated)] ring-1 ring-[var(--border-subtle)]">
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
                      "color-mix(in oklab, var(--cover, var(--accent-default)) 28%, var(--bg-elevated))",
                  }}
                >
                  <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                    {meta.label}
                  </span>
                  <span className="font-display line-clamp-4 text-[20px] font-semibold leading-[1.05] text-[var(--ink-primary)]">
                    {entry.title}
                  </span>
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/50 to-transparent"
              />
            </button>

            {!display.atMax && entry.personalStatus !== "completed" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onIncrement(entry);
                }}
                aria-label={`Mark next ${meta.unitFull.slice(0, -1).toLowerCase()} completed for ${entry.title}`}
                data-testid={`quick-inc-${entry.id}`}
                className="num absolute bottom-2.5 right-2.5 inline-flex h-8 min-w-8 translate-y-1 cursor-pointer items-center justify-center gap-0.5 rounded-full bg-white px-2 text-[12.5px] font-semibold text-black opacity-0 shadow-lg transition-[opacity,transform,background-color] duration-200 hover:bg-white/90 focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 pointer-coarse:translate-y-0 pointer-coarse:opacity-100"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />1
              </button>
            )}

            {showHairline && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-black/45"
              >
                <div className="av-fill-neutral" style={{ transform: `scaleX(${fillScale})` }} />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-0.5 px-0.5">
        <h3
          className={cn(
            "truncate font-semibold leading-snug text-[var(--ink-primary)]",
            compact ? "text-[13px]" : "text-[14px]"
          )}
        >
          {entry.title}
        </h3>
        <div
          className={cn(
            "flex items-center justify-between gap-2 text-[var(--ink-muted)]",
            compact ? "text-[12px]" : "text-[12.5px]"
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            {showStatusSubline && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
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
  "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

/** Compact density grid for larger libraries. */
export const POSTER_GRID_COMPACT =
  "grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7";

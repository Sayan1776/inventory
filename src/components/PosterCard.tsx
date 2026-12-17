import { memo, useState } from "react";
import { Plus } from "lucide-react";
import { coverVars } from "@/lib/colors";
import { prefetchImage } from "@/lib/utils";
import {
  CONTENT_TYPES,
  getProgressPercent,
  getProgressRatio,
  getShortStatusLabel,
  getStatusVar,
  isAtMaxProgress,
  type LibraryEntry,
} from "@/types/library";

interface PosterCardProps {
  entry: LibraryEntry;
  onOpenDetail: (entry: LibraryEntry) => void;
  onIncrement: (entry: LibraryEntry) => void;
  /** Show the shelf chip on the artwork (used where shelves are mixed together). */
  showStatusSubline?: boolean;
}

export const PosterCard = memo(function PosterCard({
  entry,
  onOpenDetail,
  onIncrement,
  showStatusSubline = false,
}: PosterCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = CONTENT_TYPES[entry.contentType];
  const ratio = getProgressRatio(entry);
  const percent = getProgressPercent(entry);
  const atMax = isAtMaxProgress(entry);
  const fillScale =
    percent !== null
      ? Math.max(entry.currentProgress > 0 ? 0.04 : 0, ratio)
      : entry.currentProgress > 0
        ? 0.4
        : 0;
  const showCover = entry.coverImage && !imgFailed;
  const statusVar = getStatusVar(entry.personalStatus, entry.contentType);
  const warmBanner = () => prefetchImage(entry.bannerImage);

  return (
    <article
      className="av-poster cover-tone group flex min-w-0 flex-col gap-2.5"
      style={coverVars(entry.accentColor)}
      onPointerEnter={warmBanner}
      onFocus={warmBanner}
    >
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
                    "color-mix(in oklab, var(--cover, var(--accent-default)) 34%, var(--bg-elevated))",
                }}
              >
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">{meta.label}</span>
                <span className="font-display line-clamp-4 text-[22px] font-semibold leading-[1.05] text-[var(--ink-primary)]">
                  {entry.title}
                </span>
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent"
            />
          </button>

          {showStatusSubline && (
            <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: `color-mix(in oklab, ${statusVar} 65%, white)` }}
              />
              {getShortStatusLabel(entry.personalStatus, entry.contentType)}
            </span>
          )}

          {!atMax && entry.personalStatus !== "completed" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIncrement(entry);
              }}
              aria-label={`Mark next ${meta.unitFull.slice(0, -1).toLowerCase()} completed for ${entry.title}`}
              data-testid={`quick-inc-${entry.id}`}
              className="num absolute bottom-3 right-2.5 inline-flex h-9 min-w-9 translate-y-1 cursor-pointer items-center justify-center gap-0.5 rounded-full bg-white px-2.5 text-[13px] font-semibold text-black opacity-0 shadow-lg transition-[opacity,transform,background-color] duration-200 hover:bg-white/90 focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 pointer-coarse:translate-y-0 pointer-coarse:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />1
            </button>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/40"
          >
            <div className="av-fill" style={{ transform: `scaleX(${fillScale})` }} />
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-0.5 px-0.5">
        <h3 className="truncate text-[14px] font-semibold leading-snug text-[var(--ink-primary)]">
          {entry.title}
        </h3>
        <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--ink-muted)]">
          <span className="truncate">{meta.label}</span>
          <span className="num shrink-0 text-[var(--ink-secondary)]">
            {meta.unitLabel} {entry.currentProgress}
            {entry.totalProgress ? `/${entry.totalProgress}` : ""}
          </span>
        </div>
      </div>
    </article>
  );
});

/** Shared responsive grid for poster collections. */
export const POSTER_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

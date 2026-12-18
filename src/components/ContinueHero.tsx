import { useState } from "react";
import { ArrowUpRight, BookOpen, Layers, Plus, Tv } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { coverVars } from "@/lib/colors";
import { cn, prefetchImage } from "@/lib/utils";
import {
  CONTENT_TYPES,
  getDisplayProgress,
  getReleaseLabel,
  getUnitNoun,
  type ContentType,
  type LibraryEntry,
} from "@/types/library";

interface ContinueHeroProps {
  heroEntry: LibraryEntry | null;
  candidates?: LibraryEntry[];
  onSelectHero?: (entry: LibraryEntry) => void;
  onLog: (entry: LibraryEntry) => void;
  onOpenDetail: (entry: LibraryEntry) => void;
  onAdd: () => void;
}

const TYPE_ICON: Record<ContentType, typeof Tv> = {
  anime: Tv,
  manga: BookOpen,
  manhwa: Layers,
};

function heroLabel(entry: LibraryEntry): string {
  if (entry.personalStatus === "in_progress") {
    return entry.contentType === "anime" ? "Continue watching" : "Continue reading";
  }
  if (entry.personalStatus === "on_hold") return "Resume paused";
  return "Queued next";
}

export function ContinueHero({
  heroEntry,
  candidates = [],
  onSelectHero,
  onLog,
  onOpenDetail,
  onAdd,
}: ContinueHeroProps) {
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const [failedBackdrop, setFailedBackdrop] = useState<string | null>(null);

  if (!heroEntry) {
    return (
      <section
        aria-label="Welcome"
        className="av-tactile-card relative overflow-hidden rounded-[var(--r-xl)] p-7 sm:p-10"
      >
        <div aria-hidden="true" className="av-grain pointer-events-none absolute inset-0" />
        <div className="relative max-w-xl space-y-5">
          <span className="font-editorial text-[16px] italic text-[var(--ink-secondary)]">
            01 / Getting Started
          </span>
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.6rem)] font-semibold leading-[0.98] tracking-[-0.035em] head-balance text-[var(--ink-primary)]">
            Your archive is empty.
          </h1>
          <p className="text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
            Add the anime, manga and manhwa you follow. Pull artwork and episode counts straight from AniList,
            then track progress locally on your device.
          </p>
          <div>
            <Button size="lg" onClick={onAdd} data-testid="hero-add-btn">
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>Add your first title</span>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const entry = heroEntry;
  const meta = CONTENT_TYPES[entry.contentType];
  const TypeIcon = TYPE_ICON[entry.contentType];
  const display = getDisplayProgress(entry);
  const seasonCount = entry.seasons?.length ?? 0;
  const ratio =
    display.total && display.total > 0
      ? Math.min(1, Math.max(0, display.current / display.total))
      : 0;
  const percent =
    display.total && display.total > 0 ? Math.round(ratio * 100) : null;
  const atMax = display.atMax;
  const coverOk = entry.coverImage && failedCover !== entry.coverImage;
  const rawBackdrop = entry.bannerImage || entry.coverImage;
  const hasBanner = Boolean(entry.bannerImage && failedBackdrop !== entry.bannerImage);
  const backdropOk = rawBackdrop && failedBackdrop !== rawBackdrop;
  const genres = (entry.genre || "")
    .split(",")
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 3);
  const noun = getUnitNoun(entry.contentType);
  const total = display.total;
  const switcherEntries = candidates.slice(0, 5);

  return (
    <section
      key={entry.id}
      aria-label={heroLabel(entry)}
      style={coverVars(entry.accentColor)}
      className="cover-tone av-tactile-card relative isolate overflow-hidden rounded-[var(--r-xl)]"
    >
      {backdropOk && (
        <>
          <img
            src={rawBackdrop}
            alt=""
            aria-hidden="true"
            decoding="async"
            onError={() => setFailedBackdrop(rawBackdrop ?? null)}
            className={cn(
              "pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-center",
              hasBanner ? "opacity-65 sm:opacity-75" : "scale-125 opacity-35 blur-xl sm:opacity-40"
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background: [
                "linear-gradient(100deg, var(--bg-surface) 0%, color-mix(in oklab, var(--bg-surface) 92%, transparent) 44%, color-mix(in oklab, var(--bg-surface) 56%, transparent) 78%, color-mix(in oklab, var(--bg-surface) 78%, transparent) 100%)",
                "linear-gradient(0deg, var(--bg-surface) 0%, color-mix(in oklab, var(--bg-surface) 72%, transparent) 38%, transparent 80%)",
              ].join(", "),
            }}
          />
        </>
      )}
      <div aria-hidden="true" className="av-grain pointer-events-none absolute inset-0 -z-10" />

      {/* Top exhibition hairline strip */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2 sm:px-7 sm:py-3">
        <div className="flex items-center gap-2">
          <span className="font-editorial text-[14.5px] italic text-[var(--ink-primary)] sm:text-[16px]">
            {heroLabel(entry)}
          </span>
          {seasonCount > 1 && display.seasonLabel && (
            <span className="text-[12px] text-[var(--ink-muted)] sm:text-[12.5px]">
              — {display.seasonLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Badge variant="secondary">
            <TypeIcon className="h-3 w-3" />
            {meta.label}
          </Badge>
          <Badge variant="outline" className="hidden min-[380px]:inline-flex">
            {getReleaseLabel(entry.releaseStatus, entry.contentType)}
          </Badge>
        </div>
      </div>

      {/* Main asymmetric two-column stage */}
      <div className="relative grid grid-cols-1 gap-4 p-3.5 sm:grid-cols-[minmax(0,1fr)_165px] sm:gap-7 sm:p-7 xl:grid-cols-[minmax(0,1fr)_180px]">
        {/* Left editorial typography & tactile control column */}
        <div className="flex min-w-0 flex-col justify-between gap-4 sm:gap-6">
          <div className="space-y-2 sm:space-y-3">
            <div className="flex items-start gap-3 sm:block">
              {coverOk && (
                <button
                  type="button"
                  onClick={() => onOpenDetail(entry)}
                  aria-label={`Open ${entry.title}`}
                  className="av-tactile-card aspect-[2/3] w-[64px] shrink-0 overflow-hidden rounded-[var(--r-md)] sm:hidden"
                >
                  <img
                    src={entry.coverImage}
                    alt={entry.title}
                    onError={() => setFailedCover(entry.coverImage ?? null)}
                    className="h-full w-full object-cover"
                  />
                </button>
              )}

              <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                <h1 className="font-display line-clamp-2 text-[19px] font-semibold leading-[1.06] tracking-[-0.03em] head-balance text-[var(--ink-primary)] sm:text-[clamp(1.6rem,3.4vw,2.65rem)] sm:leading-[1] sm:tracking-[-0.035em]">
                  {entry.title}
                </h1>
                {entry.altTitle && entry.altTitle !== entry.title && (
                  <p className="hidden truncate text-[13.5px] text-[var(--ink-secondary)] sm:block">
                    {entry.altTitle}
                  </p>
                )}
                {genres.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5 sm:gap-1.5">
                    {genres.slice(0, 2).map((g) => (
                      <Badge key={g} className="sm:hidden">
                        {g}
                      </Badge>
                    ))}
                    {genres.map((g) => (
                      <Badge key={`${g}-desktop`} className="hidden sm:inline-flex">
                        {g}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3.5 sm:space-y-5">
            {/* Tactile progress gauge */}
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 sm:space-y-2.5 sm:pt-4">
              <div className="flex items-baseline justify-between gap-4">
                <div className="min-w-0 text-[12.5px] text-[var(--ink-secondary)] sm:text-[13.5px]">
                  <span
                    key={`${entry.id}-${display.current}`}
                    className="av-tick num font-display mr-1.5 text-[26px] font-semibold leading-none text-[var(--ink-primary)] sm:mr-2 sm:text-[36px]"
                  >
                    {display.current}
                  </span>
                  {total
                    ? `of ${total} ${noun}s`
                    : `${noun}${display.current === 1 ? "" : "s"} logged`}
                  {seasonCount > 1 && (
                    <span className="num ml-2 text-[11.5px] text-[var(--ink-muted)] sm:text-[12px]">
                      ({entry.currentProgress}
                      {entry.totalProgress ? `/${entry.totalProgress}` : ""} total)
                    </span>
                  )}
                </div>
                {percent !== null && (
                  <span className="num text-[13px] font-semibold text-[var(--ink-primary)] sm:text-[14px]">
                    {percent}%
                  </span>
                )}
              </div>

              <div className="av-recessed h-1 w-full overflow-hidden rounded-full">
                <div
                  className="h-full origin-left rounded-full bg-[var(--ink-primary)]/80 transition-transform duration-300"
                  style={{
                    transform: `scaleX(${
                      percent !== null
                        ? Math.max(display.current > 0 ? 0.03 : 0, ratio)
                        : display.current > 0
                          ? 0.4
                          : 0
                    })`,
                  }}
                />
              </div>
            </div>

            {/* Action bar */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {atMax ? (
                <Button
                  size="lg"
                  onClick={() => onOpenDetail(entry)}
                  data-testid="hero-primary-btn"
                  className="h-9 px-3.5 text-[13px] sm:h-11 sm:px-5 sm:text-[14px]"
                >
                  <span>Review and finish</span>
                </Button>
              ) : (
                <Button
                  size="lg"
                  onClick={() => onLog(entry)}
                  data-testid="hero-primary-btn"
                  className="h-9 px-3.5 text-[13px] sm:h-11 sm:px-5 sm:text-[14px]"
                >
                  <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.5} />
                  <span>
                    Mark{" "}
                    {seasonCount > 1 && display.seasonIndex
                      ? `${entry.contentType === "anime" ? "S" : "P"}${display.seasonIndex} · `
                      : ""}
                    {meta.unitLabel} {display.current + 1}{" "}
                    {entry.contentType === "anime" ? "watched" : "read"}
                  </span>
                </Button>
              )}
              <Button
                size="lg"
                variant="secondary"
                onClick={() => onOpenDetail(entry)}
                data-testid="hero-details-btn"
                className="h-9 px-3 text-[13px] sm:h-11 sm:px-5 sm:text-[14px]"
              >
                <span>Open</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Right vertical exhibition cover plate */}
        {coverOk ? (
          <button
            type="button"
            onClick={() => onOpenDetail(entry)}
            aria-label={`Open details for ${entry.title}`}
            className="av-tactile-card group hidden aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-[var(--r-lg)] transition-[border-color] duration-200 hover:border-[var(--border-strong)] sm:block"
          >
            <img
              src={entry.coverImage}
              alt={entry.title}
              onError={() => setFailedCover(entry.coverImage ?? null)}
              className="av-poster-img h-full w-full object-cover"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenDetail(entry)}
            className="av-recessed hidden aspect-[2/3] w-full cursor-pointer items-center justify-center rounded-[var(--r-lg)] p-4 text-center sm:flex"
          >
            <span className="font-display text-[20px] font-semibold text-[var(--ink-secondary)]">
              {entry.title}
            </span>
          </button>
        )}
      </div>

      {/* Bottom mini-poster rotation deck */}
      {switcherEntries.length > 1 && onSelectHero && (
        <div className="relative border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-2.5 backdrop-blur-md sm:px-7 sm:py-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-editorial text-[13.5px] italic text-[var(--ink-secondary)]">
              Active rotation
            </span>
            <span className="num text-[11px] font-medium text-[var(--ink-muted)]">
              {Math.max(1, switcherEntries.findIndex((item) => item.id === entry.id) + 1)} / {switcherEntries.length}
            </span>
          </div>

          <div
            className="scrollbar-none -mx-1 flex snap-x snap-proximity gap-2 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3 xl:flex"
            role="listbox"
            aria-label="Switch spotlight title"
          >
            {switcherEntries.map((item) => {
              const selected = item.id === entry.id;
              const itemMeta = CONTENT_TYPES[item.contentType];
              const itemDisplay = getDisplayProgress(item);
              const itemHasSeasons = (item.seasons?.length ?? 0) > 1 && itemDisplay.seasonIndex;
              const itemCoverOk = item.coverImage && failedCover !== item.coverImage;
              const shortUnit = itemHasSeasons
                ? `${item.contentType === "anime" ? "S" : "P"}${itemDisplay.seasonIndex} · ${itemMeta.unitLabel} ${itemDisplay.current}${itemDisplay.total ? `/${itemDisplay.total}` : ""}`
                : `${itemMeta.unitLabel} ${itemDisplay.current}${itemDisplay.total ? `/${itemDisplay.total}` : ""}`;

              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-label={item.title}
                  title={item.title}
                  onPointerEnter={() => prefetchImage(item.bannerImage)}
                  onClick={() => onSelectHero(item)}
                  className={cn(
                    "group flex min-w-[168px] shrink-0 snap-start cursor-pointer items-center gap-2.5 rounded-[var(--r-md)] border p-1.5 pr-3 text-left transition-all sm:min-w-0 xl:flex-1",
                    selected
                      ? "av-keycap border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] opacity-100"
                      : "border-[var(--border-subtle)]/60 bg-[var(--bg-recessed)]/40 text-[var(--ink-secondary)] opacity-75 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]/70 hover:opacity-100"
                  )}
                >
                  <div
                    className={cn(
                      "h-10 w-7 shrink-0 overflow-hidden rounded-[4px] bg-[var(--bg-interactive)] ring-1 transition-all",
                      selected
                        ? "ring-[var(--border-strong)]"
                        : "ring-[var(--border-subtle)] grayscale-[30%] group-hover:grayscale-0"
                    )}
                  >
                    {itemCoverOk ? (
                      <img
                        src={item.coverImage}
                        alt=""
                        loading="lazy"
                        onError={() => setFailedCover(item.coverImage ?? null)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="font-display flex h-full w-full items-center justify-center text-[11px] font-semibold">
                        {item.title.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        "truncate text-[12.5px] leading-tight",
                        selected ? "font-semibold text-[var(--ink-primary)]" : "font-medium"
                      )}
                    >
                      {item.title}
                    </div>
                    <div className="num mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                      {shortUnit}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

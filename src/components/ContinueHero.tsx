import { useState } from "react";
import { BookOpen, Layers, Plus, Tv } from "lucide-react";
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
  if (entry.personalStatus === "on_hold") return "Pick up where you paused";
  return "Start next";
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

  if (!heroEntry) {
    return (
      <section
        aria-label="Welcome"
        className="relative isolate overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(65% 95% at 12% 100%, var(--accent-soft), transparent 70%)",
          }}
        />
        <div className="relative mx-auto max-w-[1360px] px-4 py-16 sm:px-6 sm:py-24 lg:px-10">
          <div className="max-w-xl space-y-5">
            <h1 className="font-display av-rise text-[clamp(2.4rem,5.4vw,3.8rem)] font-semibold leading-[0.98] head-balance">
              Your vault is waiting
            </h1>
            <p
              className="av-rise text-[16px] leading-relaxed text-[var(--ink-secondary)]"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              Add the anime, manga and manhwa you follow. Pull artwork and episode counts straight from AniList,
              then log progress in one tap.
            </p>
            <div className="av-rise" style={{ "--i": 2 } as React.CSSProperties}>
              <Button size="lg" onClick={onAdd} data-testid="hero-add-btn">
                <Plus className="h-4 w-4" />
                <span>Add your first title</span>
              </Button>
            </div>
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
  const backdrop = entry.bannerImage || entry.coverImage;
  const hasBanner = Boolean(entry.bannerImage);
  const coverOk = entry.coverImage && failedCover !== entry.coverImage;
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
      className="cover-tone relative isolate overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
    >
      {/* Edge-to-edge cinema backdrop */}
      {backdrop && (
        <img
          src={backdrop}
          alt=""
          aria-hidden="true"
          decoding="async"
          className={cn(
            "pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-center",
            hasBanner
              ? "av-hero-backdrop opacity-85"
              : "av-hero-backdrop-blur scale-125 opacity-55 blur-xl"
          )}
        />
      )}

      {/* Multi-stop cinema scrim blending seamlessly into the page canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: [
            "linear-gradient(90deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 88%, transparent) 32%, color-mix(in oklab, var(--bg-canvas) 35%, transparent) 72%, color-mix(in oklab, var(--bg-canvas) 65%, transparent) 100%)",
            "linear-gradient(0deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 55%, transparent) 28%, transparent 65%)",
            "linear-gradient(180deg, color-mix(in oklab, var(--bg-canvas) 70%, transparent) 0%, transparent 24%)",
            "radial-gradient(55% 75% at 15% 100%, color-mix(in oklab, var(--cover, var(--accent-default)) 24%, transparent), transparent 72%)",
          ].join(", "),
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[var(--bg-canvas)]/45 sm:hidden"
      />

      <div className="relative mx-auto flex min-h-[430px] max-w-[1360px] flex-col justify-end gap-8 px-4 pb-8 pt-10 sm:min-h-[490px] sm:px-6 sm:pb-12 sm:pt-14 lg:px-10 lg:pb-14">
        <div className="flex flex-col justify-end gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-6 sm:flex-row sm:items-end sm:gap-8">
            {coverOk && (
              <button
                type="button"
                onClick={() => onOpenDetail(entry)}
                aria-label={`Open details for ${entry.title}`}
                className="av-rise group hidden aspect-[2/3] w-[166px] shrink-0 cursor-pointer overflow-hidden rounded-[16px] bg-[var(--bg-elevated)] shadow-[0_32px_68px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/15 transition-transform duration-300 hover:-translate-y-1 sm:block lg:w-[196px]"
                style={{ "--i": 0 } as React.CSSProperties}
              >
                <img
                  src={entry.coverImage}
                  alt={entry.title}
                  onError={() => setFailedCover(entry.coverImage ?? null)}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>
            )}

            <div className="min-w-0 max-w-[640px] flex-1 space-y-5">
              <div className="space-y-2.5">
                <div
                  className="av-rise flex items-center gap-2 text-[13.5px] font-medium text-[var(--ink-secondary)]"
                  style={{ "--i": 1 } as React.CSSProperties}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-[var(--tone)]"
                  />
                  <span>
                    {heroLabel(entry)}
                    {seasonCount > 1 && display.seasonLabel ? ` · ${display.seasonLabel}` : ""}
                  </span>
                </div>

                <h1
                  className="font-display av-rise line-clamp-2 text-[clamp(2.15rem,4.8vw,3.9rem)] font-semibold leading-[1] tracking-[-0.035em] head-balance text-[var(--ink-primary)]"
                  style={{ "--i": 2 } as React.CSSProperties}
                >
                  {entry.title}
                </h1>

                {entry.altTitle && entry.altTitle !== entry.title && (
                  <p
                    className="av-rise truncate text-[14.5px] text-[var(--ink-secondary)]"
                    style={{ "--i": 2 } as React.CSSProperties}
                  >
                    {entry.altTitle}
                  </p>
                )}

                <div
                  className="av-rise flex flex-wrap items-center gap-2 pt-1"
                  style={{ "--i": 3 } as React.CSSProperties}
                >
                  <Badge variant="secondary">
                    <TypeIcon className="h-3.5 w-3.5" />
                    {meta.label}
                  </Badge>
                  <Badge variant="outline">
                    {getReleaseLabel(entry.releaseStatus, entry.contentType)}
                  </Badge>
                  {genres.map((g) => (
                    <Badge key={g} variant="default" className="hidden sm:inline-flex">
                      {g}
                    </Badge>
                  ))}
                </div>
              </div>

              <div
                className="av-rise max-w-[420px] space-y-2.5"
                style={{ "--i": 4 } as React.CSSProperties}
              >
                <div className="flex items-end justify-between gap-4">
                  <div className="min-w-0 text-[14px] text-[var(--ink-secondary)]">
                    <span
                      key={`${entry.id}-${display.current}`}
                      className="av-tick num font-display mr-1.5 text-[34px] font-semibold leading-none text-[var(--ink-primary)]"
                    >
                      {display.current}
                    </span>
                    {total
                      ? `of ${total} ${noun}s`
                      : `${noun}${display.current === 1 ? "" : "s"} logged`}
                    {seasonCount > 1 && (
                      <span className="num ml-2 text-[12.5px] text-[var(--ink-muted)]">
                        ({entry.currentProgress}
                        {entry.totalProgress ? `/${entry.totalProgress}` : ""} total)
                      </span>
                    )}
                  </div>
                  {percent !== null && (
                    <span className="num text-[14px] font-medium text-[var(--ink-secondary)]">
                      {percent}%
                    </span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--ink-primary)_14%,transparent)]">
                  <div
                    className="av-fill"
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

              <div
                className="av-rise flex flex-wrap items-center gap-3 pt-1"
                style={{ "--i": 5 } as React.CSSProperties}
              >
                {atMax ? (
                  <Button
                    size="lg"
                    onClick={() => onOpenDetail(entry)}
                    data-testid="hero-primary-btn"
                  >
                    <span>Review and finish</span>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={() => onLog(entry)}
                    data-testid="hero-primary-btn"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.5} />
                    <span>
                      Mark {seasonCount > 1 && display.seasonIndex ? `${entry.contentType === "anime" ? "S" : "P"}${display.seasonIndex} · ` : ""}
                      {meta.unitLabel} {display.current + 1}{" "}
                      {entry.contentType === "anime" ? "watched" : "read"}
                    </span>
                  </Button>
                )}
                <Button
                  size="lg"
                  variant="glass"
                  onClick={() => onOpenDetail(entry)}
                  data-testid="hero-details-btn"
                >
                  <span>Details</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Active queue switcher */}
          {switcherEntries.length > 1 && onSelectHero && (
            <div
              className="av-rise flex flex-col items-start gap-2.5 lg:items-end"
              style={{ "--i": 4 } as React.CSSProperties}
            >
              <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                In rotation
              </span>
              <div
                className="flex items-center gap-2.5"
                role="listbox"
                aria-label="Switch spotlight title"
              >
                {switcherEntries.map((item) => {
                  const selected = item.id === entry.id;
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
                        "group relative aspect-[2/3] w-11 shrink-0 cursor-pointer overflow-hidden rounded-[9px] bg-[var(--bg-elevated)] transition-[transform,opacity,box-shadow] duration-200 sm:w-12",
                        selected
                          ? "-translate-y-1 opacity-100 ring-2 ring-[var(--tone)] shadow-[0_12px_26px_-8px_rgba(0,0,0,0.85)]"
                          : "opacity-60 ring-1 ring-white/15 hover:-translate-y-0.5 hover:opacity-95"
                      )}
                    >
                      {item.coverImage ? (
                        <img
                          src={item.coverImage}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="font-display flex h-full w-full items-center justify-center text-[13px] font-semibold text-[var(--ink-primary)]">
                          {item.title.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

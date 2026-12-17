import { useState } from "react";
import { BookOpen, Layers, Plus, Tv } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { coverVars } from "@/lib/colors";
import {
  CONTENT_TYPES,
  getProgressPercent,
  getProgressRatio,
  getReleaseLabel,
  getUnitNoun,
  isAtMaxProgress,
  type ContentType,
  type LibraryEntry,
} from "@/types/library";

interface ContinueHeroProps {
  heroEntry: LibraryEntry | null;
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

export function ContinueHero({ heroEntry, onLog, onOpenDetail, onAdd }: ContinueHeroProps) {
  const [failedCover, setFailedCover] = useState<string | null>(null);

  if (!heroEntry) {
    return (
      <section
        aria-label="Welcome"
        className="relative isolate overflow-hidden rounded-[var(--r-hero)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-14 sm:px-12 sm:py-20"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(70% 90% at 0% 100%, var(--accent-soft), transparent 70%)",
          }}
        />
        <div className="relative max-w-xl space-y-5">
          <h1 className="font-display av-rise text-[clamp(2.25rem,5vw,3.5rem)] font-semibold leading-[1] head-balance">
            Your vault is empty
          </h1>
          <p className="av-rise text-[16px] leading-relaxed text-[var(--ink-secondary)]" style={{ "--i": 1 } as React.CSSProperties}>
            Add the anime, manga and manhwa you follow. Search AniList for artwork and episode counts, then log
            progress with one tap.
          </p>
          <div className="av-rise" style={{ "--i": 2 } as React.CSSProperties}>
            <Button size="lg" onClick={onAdd} data-testid="hero-add-btn">
              <Plus className="h-4 w-4" />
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
  const percent = getProgressPercent(entry);
  const ratio = getProgressRatio(entry);
  const atMax = isAtMaxProgress(entry);
  const backdrop = entry.bannerImage || entry.coverImage;
  const hasBanner = Boolean(entry.bannerImage);
  const coverOk = entry.coverImage && failedCover !== entry.coverImage;
  const genres = (entry.genre || "")
    .split(",")
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 3);
  const noun = getUnitNoun(entry.contentType);
  const total = entry.totalProgress;

  return (
    <section
      key={entry.id}
      aria-label={heroLabel(entry)}
      style={coverVars(entry.accentColor)}
      className="cover-tone relative isolate min-h-[440px] overflow-hidden rounded-[var(--r-hero)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:min-h-[480px]"
    >
      {backdrop && (
        <img
          src={backdrop}
          alt=""
          aria-hidden="true"
          decoding="async"
          className={
            "pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover " +
            (hasBanner
              ? "av-hero-backdrop opacity-90"
              : "av-hero-backdrop-blur scale-125 opacity-60 blur-xl")
          }
        />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: [
            "linear-gradient(90deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 80%, transparent) 36%, color-mix(in oklab, var(--bg-canvas) 14%, transparent) 100%)",
            "linear-gradient(0deg, var(--bg-canvas) 0%, color-mix(in oklab, var(--bg-canvas) 0%, transparent) 50%)",
            "radial-gradient(60% 80% at 0% 100%, color-mix(in oklab, var(--cover, var(--accent-default)) 30%, transparent), transparent 70%)",
          ].join(", "),
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[var(--bg-canvas)]/45 sm:hidden"
      />

      <div className="relative flex min-h-[inherit] flex-col justify-end gap-8 p-6 sm:flex-row sm:items-end sm:justify-start sm:p-10 lg:p-12">
        {coverOk && (
          <div
            className="av-rise hidden aspect-[2/3] w-[168px] shrink-0 overflow-hidden rounded-[18px] bg-[var(--bg-elevated)] shadow-[0_32px_64px_-24px_rgba(0,0,0,0.75)] ring-1 ring-white/15 sm:block lg:w-[200px]"
            style={{ "--i": 0 } as React.CSSProperties}
          >
            <img
              src={entry.coverImage}
              alt={entry.title}
              onError={() => setFailedCover(entry.coverImage ?? null)}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="min-w-0 max-w-[660px] flex-1 space-y-5">
          <div className="space-y-3">
            <div className="av-rise flex items-center gap-2 text-[14px] font-medium text-[var(--ink-secondary)]" style={{ "--i": 1 } as React.CSSProperties}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--tone)]" />
              {heroLabel(entry)}
            </div>

            <h1
              className="font-display av-rise line-clamp-3 text-[clamp(2.1rem,5.2vw,4rem)] font-semibold leading-[1.02] tracking-[-0.035em] head-balance text-[var(--ink-primary)]"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              {entry.title}
            </h1>

            <div className="av-rise flex flex-wrap items-center gap-2" style={{ "--i": 3 } as React.CSSProperties}>
              <Badge variant="secondary">
                <TypeIcon className="h-3.5 w-3.5" />
                {meta.label}
              </Badge>
              <Badge variant="outline">{getReleaseLabel(entry.releaseStatus, entry.contentType)}</Badge>
              {genres.map((g) => (
                <Badge key={g} variant="default" className="hidden sm:inline-flex">
                  {g}
                </Badge>
              ))}
            </div>
          </div>

          <div className="av-rise max-w-[440px] space-y-2.5" style={{ "--i": 4 } as React.CSSProperties}>
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0 text-[14px] text-[var(--ink-secondary)]">
                <span key={entry.currentProgress} className="av-tick num font-display mr-1.5 text-[34px] font-semibold leading-none text-[var(--ink-primary)]">
                  {entry.currentProgress}
                </span>
                {total ? `of ${total} ${noun}s` : `${noun}${entry.currentProgress === 1 ? "" : "s"} so far`}
              </div>
              {percent !== null && <span className="num text-[14px] font-medium text-[var(--ink-secondary)]">{percent}%</span>}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--ink-primary)_14%,transparent)]">
              <div
                className="av-fill"
                style={{
                  transform: `scaleX(${percent !== null ? Math.max(entry.currentProgress > 0 ? 0.03 : 0, ratio) : entry.currentProgress > 0 ? 0.4 : 0})`,
                }}
              />
            </div>
          </div>

          <div className="av-rise flex flex-wrap items-center gap-3 pt-1" style={{ "--i": 5 } as React.CSSProperties}>
            {atMax ? (
              <Button size="lg" onClick={() => onOpenDetail(entry)} data-testid="hero-primary-btn">
                <span>Review and finish</span>
              </Button>
            ) : (
              <Button size="lg" onClick={() => onLog(entry)} data-testid="hero-primary-btn">
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                <span>
                  Mark {meta.unitLabel} {entry.currentProgress + 1} {entry.contentType === "anime" ? "watched" : "read"}
                </span>
              </Button>
            )}
            <Button size="lg" variant="glass" onClick={() => onOpenDetail(entry)} data-testid="hero-details-btn">
              <span>Details</span>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

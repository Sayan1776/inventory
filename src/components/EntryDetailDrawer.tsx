import { useEffect, useRef, useState } from "react";
import { BookOpen, ExternalLink, Layers, Loader2, Minus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RatingSlider } from "@/components/ui/rating-slider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  deriveSeasonLabel,
  fetchAniListSeasonChain,
  searchAniListMedia,
  type AniListSeasonCandidate,
  type AniListSuggestion,
} from "@/lib/anilist";
import { coverVars } from "@/lib/colors";
import {
  getImmediateReadTarget,
  resolveMangaReadTarget,
  type ResolvedReadResult,
} from "@/lib/readers";
import { cn } from "@/lib/utils";
import {
  computeSeriesRollup,
  CONTENT_TYPES,
  formatRelativeDate,
  getActiveSeason,
  getProgressPercent,
  getReleaseLabel,
  getShortStatusLabel,
  getStatusVar,
  getUnitNoun,
  hasSeasons,
  isReadableFormat,
  sanitizeExternalUrl,
  WEEKDAYS,
  type LibraryEntry,
  type PersonalStatus,
  type SeasonEntry,
} from "@/types/library";

interface EntryDetailDrawerProps {
  entry: LibraryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateEntry: (id: string, patch: Partial<LibraryEntry>) => Promise<void>;
  onIncrement: (entry: LibraryEntry, seasonId?: string) => Promise<void>;
  onDecrement: (entry: LibraryEntry, seasonId?: string) => Promise<void>;
  onEdit: (entry: LibraryEntry) => void;
  onDelete: (id: string) => Promise<void>;
}

export function EntryDetailDrawer({
  entry: propEntry,
  open,
  onOpenChange,
  onUpdateEntry,
  onIncrement,
  onDecrement,
  onEdit,
  onDelete,
}: EntryDetailDrawerProps) {
  const lastEntryRef = useRef<LibraryEntry | null>(null);
  if (propEntry) {
    lastEntryRef.current = propEntry;
  }
  const entry = propEntry || lastEntryRef.current;

  const [syncedEntry, setSyncedEntry] = useState<LibraryEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draftProgress, setDraftProgress] = useState("0");
  const [draftTotal, setDraftTotal] = useState("");
  const [draftNotes, setDraftNotes] = useState("");

  const [addSeasonOpen, setAddSeasonOpen] = useState(false);
  const [newSeasonLabel, setNewSeasonLabel] = useState("");
  const [newSeasonTotal, setNewSeasonTotal] = useState("");
  const [sequelLoading, setSequelLoading] = useState(false);
  const [sequelSuggestions, setSequelSuggestions] = useState<AniListSeasonCandidate[]>([]);
  const [sequelError, setSequelError] = useState<string | null>(null);
  const [seasonAniQuery, setSeasonAniQuery] = useState("");
  const [seasonAniResults, setSeasonAniResults] = useState<AniListSuggestion[]>([]);
  const [seasonAniLoading, setSeasonAniLoading] = useState(false);

  const [readResult, setReadResult] = useState<ResolvedReadResult | null>(null);
  const [readResolving, setReadResolving] = useState(false);
  const [customLinkOpen, setCustomLinkOpen] = useState(false);
  const [draftReadUrl, setDraftReadUrl] = useState("");

  if (propEntry && propEntry !== syncedEntry) {
    setSyncedEntry(propEntry);
    const activeS = getActiveSeason(propEntry);
    setDraftProgress(String(activeS ? activeS.currentProgress : propEntry.currentProgress));
    const activeTot = activeS ? activeS.totalProgress : propEntry.totalProgress;
    setDraftTotal(activeTot !== null && activeTot !== undefined ? String(activeTot) : "");
    setDraftNotes(propEntry.notes || "");
    setDraftReadUrl(propEntry.readUrl || "");
    if (propEntry.id !== syncedEntry?.id) {
      setConfirmDelete(false);
      setAddSeasonOpen(false);
      setNewSeasonLabel("");
      setNewSeasonTotal("");
      setSequelSuggestions([]);
      setSequelError(null);
      setSeasonAniQuery("");
      setSeasonAniResults([]);
      setCustomLinkOpen(false);
      setReadResult(null);
    }
  }

  const effectSeason = entry ? getActiveSeason(entry) : null;
  const effectProgress = entry
    ? (effectSeason ? effectSeason.currentProgress : entry.currentProgress)
    : 0;
  const effectStatus = entry
    ? (effectSeason ? effectSeason.personalStatus : entry.personalStatus)
    : "planned";
  const targetReadChapter = effectStatus === "completed" ? 1 : effectProgress + 1;
  const entryId = entry?.id;
  const entryTitle = entry?.title;
  const entryAltTitle = entry?.altTitle;
  const entryType = entry?.contentType;
  const entryAniId = entry?.anilistId;
  const entryReadUrl = entry?.readUrl;

  useEffect(() => {
    if (!open || !entryId || !entryTitle || !entryType || !isReadableFormat(entryType)) {
      setReadResolving(false);
      return;
    }

    let cancelled = false;
    setReadResolving(true);
    void resolveMangaReadTarget({
      title: entryTitle,
      altTitle: entryAltTitle,
      contentType: entryType,
      anilistId: entryAniId,
      targetChapter: targetReadChapter,
      readUrl: entryReadUrl,
    })
      .then((res) => {
        if (!cancelled) setReadResult(res);
      })
      .finally(() => {
        if (!cancelled) setReadResolving(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, entryId, entryTitle, entryAltTitle, entryType, entryAniId, targetReadChapter, entryReadUrl]);

  useEffect(() => {
    if (!addSeasonOpen || seasonAniQuery.trim().length < 2 || !propEntry) {
      setSeasonAniResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSeasonAniLoading(true);
      try {
        const res = await searchAniListMedia(seasonAniQuery, propEntry.contentType);
        setSeasonAniResults(res);
      } catch {
        setSeasonAniResults([]);
      } finally {
        setSeasonAniLoading(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [addSeasonOpen, seasonAniQuery, propEntry]);

  if (!entry) return null;

  const meta = CONTENT_TYPES[entry.contentType];
  const nested = hasSeasons(entry);
  const activeSeason = getActiveSeason(entry);
  const displayProgress = activeSeason ? activeSeason.currentProgress : entry.currentProgress;
  const displayTotal = activeSeason ? activeSeason.totalProgress : entry.totalProgress;
  const displayStatus = activeSeason ? activeSeason.personalStatus : entry.personalStatus;

  const percent =
    displayTotal && displayTotal > 0
      ? Math.round(Math.min(1, Math.max(0, displayProgress / displayTotal)) * 100)
      : null;
  const seriesPercent = getProgressPercent(entry);

  const backdropUrl = entry.bannerImage || entry.coverImage;
  const isAtMax =
    displayTotal !== null &&
    displayTotal !== undefined &&
    displayProgress >= displayTotal;

  const commitProgressInput = async () => {
    const parsed = Number.parseInt(draftProgress, 10);
    if (Number.isNaN(parsed) || parsed < 0) {
      setDraftProgress(String(displayProgress));
      return;
    }
    const clamped =
      displayTotal !== null && displayTotal !== undefined
        ? Math.min(parsed, displayTotal)
        : parsed;

    if (clamped === displayProgress) return;

    if (nested && entry.seasons && activeSeason) {
      let nextSeasonStatus = activeSeason.personalStatus;
      if (clamped > activeSeason.currentProgress && (nextSeasonStatus === "planned" || nextSeasonStatus === "on_hold")) {
        nextSeasonStatus = "in_progress";
      }
      if (
        activeSeason.totalProgress &&
        clamped >= activeSeason.totalProgress &&
        nextSeasonStatus === "in_progress"
      ) {
        nextSeasonStatus = "completed";
      }
      const nextSeasons = entry.seasons.map((s) =>
        s.id === activeSeason.id
          ? { ...s, currentProgress: clamped, personalStatus: nextSeasonStatus }
          : s
      );
      await onUpdateEntry(entry.id, computeSeriesRollup(nextSeasons, activeSeason.id));
    } else {
      const autoComplete =
        entry.totalProgress &&
        clamped >= entry.totalProgress &&
        entry.personalStatus === "in_progress"
          ? { personalStatus: "completed" as PersonalStatus }
          : {};
      await onUpdateEntry(entry.id, {
        currentProgress: clamped,
        ...autoComplete,
      });
    }
  };

  const commitTotalInput = async () => {
    const raw = draftTotal.trim();
    let parsed: number | null = null;
    if (raw !== "") {
      const n = Number.parseInt(raw, 10);
      if (Number.isNaN(n) || n < 1) {
        setDraftTotal(
          displayTotal !== null && displayTotal !== undefined ? String(displayTotal) : ""
        );
        return;
      }
      parsed = n;
    }

    const savedTotal =
      nested && activeSeason
        ? (activeSeason.totalProgress ?? null)
        : (entry.totalProgress ?? null);

    if (parsed === savedTotal) return;

    if (nested && entry.seasons && activeSeason) {
      const nextProgress =
        parsed !== null
          ? Math.min(activeSeason.currentProgress, parsed)
          : activeSeason.currentProgress;
      let nextSeasonStatus = activeSeason.personalStatus;
      if (parsed !== null && nextProgress >= parsed && nextSeasonStatus === "in_progress") {
        nextSeasonStatus = "completed";
      }
      const nextSeasons = entry.seasons.map((s) =>
        s.id === activeSeason.id
          ? {
              ...s,
              totalProgress: parsed,
              currentProgress: nextProgress,
              personalStatus: nextSeasonStatus,
            }
          : s
      );
      await onUpdateEntry(entry.id, computeSeriesRollup(nextSeasons, activeSeason.id));
    } else {
      const nextProgress =
        parsed !== null ? Math.min(entry.currentProgress, parsed) : entry.currentProgress;
      const autoComplete =
        parsed !== null && nextProgress >= parsed && entry.personalStatus === "in_progress"
          ? { personalStatus: "completed" as PersonalStatus }
          : {};
      await onUpdateEntry(entry.id, {
        totalProgress: parsed,
        ...(nextProgress !== entry.currentProgress ? { currentProgress: nextProgress } : {}),
        ...autoComplete,
      });
    }
  };

  const handleShelfChange = async (status: PersonalStatus) => {
    if (nested && entry.seasons && activeSeason) {
      if (activeSeason.personalStatus === status) return;
      const nextProgress =
        status === "completed" && activeSeason.totalProgress && activeSeason.totalProgress > 0
          ? activeSeason.totalProgress
          : activeSeason.currentProgress;
      if (nextProgress !== activeSeason.currentProgress) {
        setDraftProgress(String(nextProgress));
      }
      const nextSeasons = entry.seasons.map((s) =>
        s.id === activeSeason.id
          ? { ...s, personalStatus: status, currentProgress: nextProgress }
          : s
      );
      await onUpdateEntry(entry.id, computeSeriesRollup(nextSeasons, activeSeason.id));
    } else if (entry.personalStatus !== status) {
      const nextProgress =
        status === "completed" && entry.totalProgress && entry.totalProgress > 0
          ? entry.totalProgress
          : entry.currentProgress;
      if (nextProgress !== entry.currentProgress) {
        setDraftProgress(String(nextProgress));
      }
      await onUpdateEntry(entry.id, {
        personalStatus: status,
        ...(nextProgress !== entry.currentProgress ? { currentProgress: nextProgress } : {}),
      });
    }
  };

  const ensureBaseSeasonList = (): SeasonEntry[] => {
    if (entry.seasons && entry.seasons.length > 0) return entry.seasons;
    return [
      {
        id: entry.anilistId ? `season-${entry.anilistId}` : `season-${entry.id}-1`,
        label: entry.contentType === "anime" ? "Season 1" : "Part 1",
        anilistId: entry.anilistId,
        anilistUrl: entry.anilistUrl,
        coverImage: entry.coverImage,
        releaseStatus: entry.releaseStatus,
        personalStatus: entry.personalStatus,
        currentProgress: entry.currentProgress,
        totalProgress: entry.totalProgress ?? null,
      },
    ];
  };

  const handleAddManualSeason = async () => {
    const cleanLabel = newSeasonLabel.trim();
    if (!cleanLabel) return;
    const tot = newSeasonTotal.trim() === "" ? null : Number.parseInt(newSeasonTotal, 10);
    const validTotal = tot !== null && !Number.isNaN(tot) && tot > 0 ? tot : null;
    const base = ensureBaseSeasonList();
    const nextSeason: SeasonEntry = {
      id: `season-${Date.now().toString(36)}`,
      label: cleanLabel,
      releaseStatus: entry.releaseStatus,
      personalStatus: "planned",
      currentProgress: 0,
      totalProgress: validTotal,
    };
    const nextSeasons = [...base, nextSeason];
    await onUpdateEntry(entry.id, computeSeriesRollup(nextSeasons, nextSeason.id));
    setNewSeasonLabel("");
    setNewSeasonTotal("");
    setAddSeasonOpen(false);
  };

  const handleFindSequels = async () => {
    if (!entry.anilistId) return;
    setSequelLoading(true);
    setSequelError(null);
    try {
      const chain = await fetchAniListSeasonChain(entry.anilistId);
      const existingIds = new Set(
        (entry.seasons || []).map((s) => s.anilistId).filter((id): id is number => Boolean(id))
      );
      if (entry.anilistId) existingIds.add(entry.anilistId);
      const missing = chain.seasons.filter((c) => !existingIds.has(c.anilistId));
      setSequelSuggestions(missing);
      if (missing.length === 0) {
        setSequelError("All connected AniList seasons are already in this series.");
      }
    } catch (err) {
      setSequelError(err instanceof Error ? err.message : "Could not reach AniList.");
    } finally {
      setSequelLoading(false);
    }
  };

  const handleAttachAniListSeason = async (candidate: AniListSeasonCandidate) => {
    const base = ensureBaseSeasonList();
    const nextSeason: SeasonEntry = {
      id: `season-${candidate.anilistId}`,
      label: candidate.suggestedLabel,
      anilistId: candidate.anilistId,
      anilistUrl: candidate.anilistUrl,
      format: candidate.format,
      seasonYear: candidate.seasonYear,
      coverImage: candidate.coverImage || undefined,
      releaseStatus: candidate.releaseStatus,
      personalStatus: "planned",
      currentProgress: 0,
      totalProgress: candidate.totalProgress,
    };
    const nextSeasons = [...base, nextSeason];
    await onUpdateEntry(entry.id, computeSeriesRollup(nextSeasons, nextSeason.id));
    setSequelSuggestions((prev) => prev.filter((item) => item.anilistId !== candidate.anilistId));
  };

  const handleAttachSuggestionAsSeason = async (s: AniListSuggestion) => {
    const base = ensureBaseSeasonList();
    const label = deriveSeasonLabel(s.title, entry.title, base.length, entry.contentType);
    const nextSeason: SeasonEntry = {
      id: `season-${s.anilistId}`,
      label,
      anilistId: s.anilistId,
      anilistUrl: s.anilistUrl,
      format: s.format,
      seasonYear: s.seasonYear,
      coverImage: s.coverImage || undefined,
      releaseStatus: s.releaseStatus,
      personalStatus: "planned",
      currentProgress: 0,
      totalProgress: s.totalProgress,
    };
    const nextSeasons = [...base, nextSeason];
    await onUpdateEntry(entry.id, computeSeriesRollup(nextSeasons, nextSeason.id));
    setSeasonAniQuery("");
    setSeasonAniResults([]);
    setSequelSuggestions((prev) => prev.filter((item) => item.anilistId !== s.anilistId));
  };

  const handleToggleAddSeason = () => {
    const nextOpen = !addSeasonOpen;
    setAddSeasonOpen(nextOpen);
    if (nextOpen && entry.anilistId && sequelSuggestions.length === 0 && !sequelLoading) {
      void handleFindSequels();
    }
  };

  const handleRemoveSeason = async (seasonId: string) => {
    if (!entry.seasons) return;
    const remaining = entry.seasons.filter((s) => s.id !== seasonId);
    if (remaining.length <= 1) {
      const sole = remaining[0];
      await onUpdateEntry(entry.id, {
        seasons: undefined,
        activeSeasonId: undefined,
        currentProgress: sole ? sole.currentProgress : 0,
        totalProgress: sole ? sole.totalProgress : null,
        personalStatus: sole ? sole.personalStatus : entry.personalStatus,
      });
    } else {
      const nextPreferred = activeSeason?.id === seasonId ? undefined : activeSeason?.id;
      await onUpdateEntry(entry.id, computeSeriesRollup(remaining, nextPreferred));
    }
  };

  const commitNotes = async () => {
    const clean = draftNotes.trim();
    if (clean !== (entry.notes || "")) {
      await onUpdateEntry(entry.id, { notes: clean || undefined });
    }
  };

  const STATUS_ORDER: PersonalStatus[] = ["in_progress", "planned", "on_hold", "completed", "dropped"];
  const noun = getUnitNoun(entry.contentType);
  const readable = isReadableFormat(entry.contentType);

  const primaryReadTarget = readable
    ? (readResult?.primary ?? getImmediateReadTarget({ title: entry.title, readUrl: entry.readUrl }))
    : null;
  const shortReadLabel =
    primaryReadTarget?.source === "mangadex_chapter"
      ? `Read Ch. ${displayStatus === "completed" ? 1 : displayProgress + 1}`
      : "Read";

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="cover-tone flex flex-col gap-0 overflow-hidden p-0"
          style={coverVars(entry.accentColor)}
        >
          {/* Independent scroll container keeps sticky footer isolated from slider thumb z-index */}
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
            {/* Artwork Header */}
            <div className="relative overflow-hidden bg-[var(--bg-elevated)] px-5 pb-5 pt-14 sm:px-6 sm:pb-6 sm:pt-16 [contain:layout_paint]">
              {backdropUrl && (
                <img
                  src={backdropUrl}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className={cn(
                    "pointer-events-none absolute inset-0 h-full w-full object-cover transform-gpu",
                    entry.bannerImage ? "opacity-75" : "scale-125 opacity-55 blur-xl"
                  )}
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, color-mix(in oklab, var(--bg-surface) 18%, transparent) 0%, color-mix(in oklab, var(--bg-surface) 74%, transparent) 62%, var(--bg-surface) 100%)",
                }}
              />

              <div className="relative z-10 flex items-end gap-4 sm:gap-5">
                <div className="aspect-[2/3] w-[82px] shrink-0 overflow-hidden rounded-[var(--r-md)] bg-[var(--bg-interactive)] shadow-[0_24px_48px_-18px_rgba(0,0,0,0.85)] ring-1 ring-white/15 sm:w-[98px] sm:rounded-[12px]">
                  {entry.coverImage ? (
                    <img src={entry.coverImage} alt={entry.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="font-display flex h-full w-full items-center justify-center text-[24px] font-semibold text-[var(--ink-secondary)] sm:text-[28px]">
                      {entry.title.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2 pb-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[var(--ink-secondary)]">
                    <span className="rounded-[var(--r-sm)] bg-[var(--bg-surface)]/80 px-2 py-0.5 text-[var(--ink-primary)] backdrop-blur-sm">
                      {meta.label}
                    </span>
                    <span className="rounded-[var(--r-sm)] bg-[var(--bg-surface)]/65 px-2 py-0.5 backdrop-blur-sm">
                      {getReleaseLabel(entry.releaseStatus, entry.contentType)}
                    </span>
                    {entry.isSample && (
                      <span className="rounded-[var(--r-sm)] bg-[var(--bg-surface)]/65 px-2 py-0.5 backdrop-blur-sm">
                        Sample
                      </span>
                    )}
                  </div>

                  <SheetTitle className="font-display text-[23px] font-semibold leading-[1.06] tracking-[-0.03em] head-balance text-[var(--ink-primary)] sm:text-[29px]">
                    {entry.title}
                  </SheetTitle>

                  {entry.altTitle && entry.altTitle !== entry.title ? (
                    <SheetDescription className="truncate text-[13px] text-[var(--ink-secondary)]">
                      {entry.altTitle}
                    </SheetDescription>
                  ) : (
                    <SheetDescription className="sr-only">Details for {entry.title}</SheetDescription>
                  )}
                </div>
              </div>

              {/* Genres tucked cleanly into header */}
              {entry.genre && (
                <div className="relative z-10 mt-4 flex flex-wrap gap-1.5">
                  {entry.genre.split(",").map((g) => (
                    <span
                      key={g.trim()}
                      className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--ink-secondary)] backdrop-blur-sm"
                    >
                      {g.trim()}
                    </span>
                  ))}
                </div>
              )}

              {/* Primary Hero Action Bar */}
              <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  disabled={isAtMax}
                  onClick={() => onIncrement(entry, activeSeason?.id)}
                  data-testid="drawer-increment-btn"
                  className="flex-1 sm:flex-none sm:min-w-[190px]"
                >
                  {!isAtMax && <Plus className="h-4 w-4" strokeWidth={2.5} />}
                  <span>
                    {isAtMax
                      ? "Completed"
                      : `${meta.unitLabel} ${displayProgress + 1} ${entry.contentType === "anime" ? "watched" : "read"}`}
                  </span>
                </Button>

                {readable && primaryReadTarget && (
                  <Button variant="secondary" asChild data-testid="drawer-read-btn" title={primaryReadTarget.label}>
                    <a href={primaryReadTarget.url} target="_blank" rel="noreferrer">
                      {readResolving && !entry.readUrl ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <BookOpen className="h-4 w-4" />
                      )}
                      <span>{shortReadLabel}</span>
                    </a>
                  </Button>
                )}
              </div>
            </div>

            {/* Archival Hairline Sections */}
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {/* Progress */}
              <section className="space-y-4 px-5 py-5 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[13px] font-medium text-[var(--ink-secondary)]">
                      Progress
                    </h3>
                    {nested && activeSeason && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--r-sm)] bg-[var(--bg-recessed)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ink-primary)]">
                        <Layers className="h-3 w-3 text-[var(--ink-muted)]" />
                        {activeSeason.label}
                      </span>
                    )}
                  </div>
                  {nested && (
                    <span className="num text-[12px] text-[var(--ink-muted)]">
                      {entry.currentProgress}
                      {entry.totalProgress ? `/${entry.totalProgress}` : ""} total
                      {seriesPercent !== null ? ` (${seriesPercent}%)` : ""}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex items-baseline gap-2">
                    <span className="num font-display text-[42px] font-semibold leading-none tracking-[-0.045em] text-[var(--ink-primary)]">
                      {displayProgress}
                    </span>
                    <span className="text-[14px] text-[var(--ink-secondary)]">
                      {displayTotal
                        ? `of ${displayTotal} ${noun}s`
                        : `${noun}${displayProgress === 1 ? "" : "s"} logged`}
                    </span>
                    {percent !== null && (
                      <span className="num rounded-[var(--r-sm)] bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                        {percent}%
                      </span>
                    )}
                  </div>

                  {/* Compact stepper + editable Total */}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      disabled={displayProgress <= 0}
                      onClick={() => onDecrement(entry, activeSeason?.id)}
                      aria-label="Decrement progress by 1"
                      className="h-9 w-9"
                    >
                      <Minus className="h-4 w-4" />
                    </Button>

                    <Input
                      type="number"
                      min={0}
                      max={displayTotal ?? undefined}
                      value={draftProgress}
                      onChange={(e) => setDraftProgress(e.target.value)}
                      onBlur={commitProgressInput}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      aria-label="Current progress number"
                      className="num h-9 w-16 text-center text-[13.5px]"
                    />

                    <span className="text-[13px] text-[var(--ink-muted)]">/</span>

                    <Input
                      id="drawer-total-input"
                      type="number"
                      min={1}
                      value={draftTotal}
                      onChange={(e) => setDraftTotal(e.target.value)}
                      onBlur={() => void commitTotalInput()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      placeholder="TBA"
                      aria-label={`Total ${noun}s${nested && activeSeason ? ` for ${activeSeason.label}` : ""}`}
                      className="num h-9 w-16 text-center text-[13.5px]"
                    />
                  </div>
                </div>
              </section>

              {/* Shelf */}
              <section className="space-y-3 px-5 py-5 sm:px-6">
                <div className="text-[13px] font-medium text-[var(--ink-secondary)]" id="shelf-label">
                  {nested && activeSeason ? `Shelf (${activeSeason.label})` : "Shelf"}
                </div>
                <div role="radiogroup" aria-labelledby="shelf-label" className="flex flex-wrap gap-1.5">
                  {STATUS_ORDER.map((status) => {
                    const selected = displayStatus === status;
                    const color = getStatusVar(status, entry.contentType);
                    return (
                      <button
                        key={status}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => void handleShelfChange(status)}
                        className={cn(
                          "inline-flex h-8.5 cursor-pointer items-center gap-2 rounded-[var(--r-md)] border px-3 text-[12.5px] font-medium transition-colors",
                          selected
                            ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                            : "border-[var(--border-subtle)] bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--ink-primary)]"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn("h-2 w-2 rounded-full transition-opacity", !selected && "opacity-65")}
                          style={{ background: color }}
                        />
                        {getShortStatusLabel(status, entry.contentType)}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Nested Seasons / Parts */}
              <section className="space-y-3 px-5 py-5 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--ink-secondary)]">
                    <span>{entry.contentType === "anime" ? "Seasons" : "Parts & sequels"}</span>
                    {nested && entry.seasons && (
                      <span className="num text-[var(--ink-muted)]">{entry.seasons.length}</span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleToggleAddSeason}
                    className="h-8 px-2.5 text-[12.5px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{addSeasonOpen ? "Close" : "Add season"}</span>
                  </Button>
                </div>

                {nested && entry.seasons && (
                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--r-lg)] border border-[var(--border-subtle)]">
                    {entry.seasons.map((s) => {
                      const isSelected = activeSeason?.id === s.id;
                      const sAtMax =
                        s.totalProgress !== null &&
                        s.totalProgress !== undefined &&
                        s.currentProgress >= s.totalProgress;
                      const sColor = getStatusVar(s.personalStatus, entry.contentType);
                      return (
                        <div
                          key={s.id}
                          className={cn(
                            "flex items-center gap-2.5 border-l-2 py-2.5 pl-3 pr-2.5 transition-colors",
                            isSelected
                              ? "border-l-[var(--ink-primary)] bg-[var(--bg-elevated)]"
                              : "border-l-transparent bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]/55"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setDraftProgress(String(s.currentProgress));
                              setDraftTotal(
                                s.totalProgress !== null && s.totalProgress !== undefined
                                  ? String(s.totalProgress)
                                  : ""
                              );
                              void onUpdateEntry(entry.id, { activeSeasonId: s.id });
                            }}
                            className="min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ background: sColor }}
                              />
                              <span
                                className={cn(
                                  "truncate text-[13.5px]",
                                  isSelected
                                    ? "font-semibold text-[var(--ink-primary)]"
                                    : "font-medium text-[var(--ink-secondary)]"
                                )}
                              >
                                {s.label}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 pl-4 text-[12px] text-[var(--ink-muted)]">
                              <span>{getShortStatusLabel(s.personalStatus, entry.contentType)}</span>
                              <span className="num text-[var(--ink-secondary)]">
                                {meta.unitLabel} {s.currentProgress}
                                {s.totalProgress ? `/${s.totalProgress}` : " / TBA"}
                              </span>
                              {s.seasonYear ? <span className="num">{s.seasonYear}</span> : null}
                            </div>
                          </button>

                          {!sAtMax && s.personalStatus !== "completed" && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-7.5 px-2.5"
                              onClick={() => onIncrement(entry, s.id)}
                              aria-label={`Mark next ${noun} done for ${s.label}`}
                            >
                              <Plus className="h-3 w-3" strokeWidth={2.5} />
                              <span className="num text-[12px]">1</span>
                            </Button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleRemoveSeason(s.id)}
                            aria-label={`Remove ${s.label}`}
                            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--r-sm)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-interactive)] hover:text-[var(--ink-primary)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {addSeasonOpen && (
                  <div className="min-w-0 space-y-3 overflow-hidden rounded-[var(--r-lg)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5">
                    {/* Search AniList for any season/sequel */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--ink-muted)]" />
                        <Input
                          value={seasonAniQuery}
                          onChange={(e) => setSeasonAniQuery(e.target.value)}
                          placeholder={`Search AniList for ${entry.contentType === "anime" ? "another season or movie" : "a sequel or part"}`}
                          className="bg-[var(--bg-surface)] pl-9"
                        />
                      </div>

                      {seasonAniLoading && (
                        <div className="flex items-center gap-2 text-[12.5px] text-[var(--ink-secondary)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Searching AniList…</span>
                        </div>
                      )}

                      {seasonAniResults.length > 0 && (
                        <div className="max-h-44 w-full min-w-0 divide-y divide-[var(--border-subtle)] overflow-y-auto overflow-x-hidden rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                          {seasonAniResults.map((s) => (
                            <button
                              key={s.anilistId}
                              type="button"
                              onClick={() => void handleAttachSuggestionAsSeason(s)}
                              className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                  {s.title}
                                </div>
                                <div className="text-[12px] text-[var(--ink-muted)]">
                                  {s.format || meta.label}
                                  {s.seasonYear ? ` · ${s.seasonYear}` : ""}
                                  {s.totalProgress ? ` · ${s.totalProgress} ${meta.unitLabel}` : ""}
                                </div>
                              </div>
                              <span className="av-keycap shrink-0 rounded-[var(--r-sm)] px-2.5 py-0.5 text-[12px] font-medium">
                                Add
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {entry.anilistId && (
                      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                            Connected on AniList
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={sequelLoading}
                            onClick={() => void handleFindSequels()}
                            className="h-7 px-2 text-[12px]"
                          >
                            {sequelLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                            <span>Refresh</span>
                          </Button>
                        </div>

                        {sequelError && (
                          <p className="text-[12.5px] text-[var(--ink-muted)]">{sequelError}</p>
                        )}

                        {sequelSuggestions.length > 0 && (
                          <div className="max-h-40 w-full min-w-0 divide-y divide-[var(--border-subtle)] overflow-y-auto overflow-x-hidden rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                            {sequelSuggestions.map((cand) => (
                              <button
                                key={cand.anilistId}
                                type="button"
                                onClick={() => void handleAttachAniListSeason(cand)}
                                className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                    {cand.suggestedLabel}
                                  </div>
                                  <div className="text-[12px] text-[var(--ink-muted)]">
                                    {cand.format || meta.label}
                                    {cand.seasonYear ? ` · ${cand.seasonYear}` : ""}
                                    {cand.totalProgress ? ` · ${cand.totalProgress} ${meta.unitLabel}` : ""}
                                  </div>
                                </div>
                                <span className="shrink-0 rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-[12px] font-medium">
                                  Add
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Manual quick-add */}
                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <span className="block text-[12.5px] font-medium text-[var(--ink-secondary)]">
                        Or add manually
                      </span>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          value={newSeasonLabel}
                          onChange={(e) => setNewSeasonLabel(e.target.value)}
                          placeholder={entry.contentType === "anime" ? "e.g. Season 2" : "e.g. Part 2"}
                          className="bg-[var(--bg-surface)]"
                        />
                        <Input
                          type="number"
                          min={1}
                          value={newSeasonTotal}
                          onChange={(e) => setNewSeasonTotal(e.target.value)}
                          placeholder={entry.contentType === "anime" ? "Episodes" : "Chapters"}
                          className="bg-[var(--bg-surface)] sm:w-28"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={!newSeasonLabel.trim()}
                          onClick={() => void handleAddManualSeason()}
                          className="h-10 shrink-0"
                        >
                          Add
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Schedule & Reading Source */}
              {(readable || entry.releaseDay || entry.releaseStatus === "airing" || entry.releaseStatus === "ongoing") && (
                <section className="space-y-4 px-5 py-5 sm:px-6">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[var(--ink-secondary)]">
                        Weekly release day
                      </span>
                      {entry.releaseDay && (
                        <button
                          type="button"
                          onClick={() => void onUpdateEntry(entry.id, { releaseDay: undefined })}
                          className="cursor-pointer text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAYS.map((wd) => {
                        const active = entry.releaseDay === wd.id;
                        return (
                          <button
                            key={wd.id}
                            type="button"
                            onClick={() =>
                              void onUpdateEntry(entry.id, {
                                releaseDay: active ? undefined : wd.id,
                              })
                            }
                            className={cn(
                              "h-8 cursor-pointer rounded-[var(--r-sm)] border text-[12px] font-medium transition-colors",
                              active
                                ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                                : "border-[var(--border-subtle)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                            )}
                          >
                            {wd.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {readable && (() => {
                    const activePrimary =
                      readResult?.primary ?? getImmediateReadTarget({ title: entry.title, readUrl: entry.readUrl });
                    const altSources = readResult?.alternatives ?? [];

                    return (
                      <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[13px]">
                            <span className="font-medium text-[var(--ink-secondary)]">Reading source</span>
                            <span className="rounded-[var(--r-sm)] bg-[var(--bg-recessed)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ink-primary)]">
                              {readResolving && !entry.readUrl ? "Resolving…" : activePrimary.badge}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCustomLinkOpen((prev) => !prev)}
                            className="cursor-pointer text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          >
                            {customLinkOpen ? "Close" : entry.readUrl ? "Edit link" : "Set custom URL"}
                          </button>
                        </div>

                        {altSources.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {altSources.map((alt) => (
                              <a
                                key={alt.url}
                                href={alt.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-7 items-center gap-1 rounded-[var(--r-sm)] border border-[var(--border-subtle)] px-2.5 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                              >
                                <span>{alt.badge}</span>
                                <ExternalLink className="h-3 w-3 opacity-70" />
                              </a>
                            ))}
                          </div>
                        )}

                        {customLinkOpen && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Input
                              type="url"
                              value={draftReadUrl}
                              onChange={(e) => setDraftReadUrl(e.target.value)}
                              placeholder="https://... direct series or chapter URL"
                              className="h-9 min-w-[200px] flex-1"
                            />
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                const clean = sanitizeExternalUrl(draftReadUrl);
                                setReadResult(null);
                                void onUpdateEntry(entry.id, { readUrl: clean });
                                setDraftReadUrl(clean || "");
                                setCustomLinkOpen(false);
                              }}
                            >
                              Save
                            </Button>
                            {entry.readUrl && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setDraftReadUrl("");
                                  setReadResult(null);
                                  void onUpdateEntry(entry.id, { readUrl: undefined });
                                  setCustomLinkOpen(false);
                                }}
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </section>
              )}

              {/* Rating */}
              <section className="px-5 py-5 sm:px-6">
                <RatingSlider
                  id="drawer-rating-slider"
                  label="Your rating"
                  value={entry.rating ?? null}
                  onCommit={(next) => void onUpdateEntry(entry.id, { rating: next })}
                />
              </section>

              {/* Notes */}
              <section className="space-y-2.5 px-5 py-5 sm:px-6">
                <div className="flex items-center justify-between">
                  <label htmlFor="drawer-notes" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                    Notes
                  </label>
                  {draftNotes.trim() !== (entry.notes || "") && (
                    <Button size="sm" variant="secondary" onClick={commitNotes}>
                      Save note
                    </Button>
                  )}
                </div>
                <Textarea
                  id="drawer-notes"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  onBlur={commitNotes}
                  placeholder="Where you stopped, what stood out"
                />
                <div className="num pt-1 text-[12px] text-[var(--ink-muted)]">
                  Updated {formatRelativeDate(entry.updatedAt)}
                </div>
              </section>
            </div>
          </div>

          {/* Fixed isolated footer (never overlapped by scrolled controls) */}
          <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5 sm:pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => onEdit(entry)} className="h-9 px-3.5">
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Button>
              {entry.anilistUrl && (
                <Button variant="ghost" size="sm" asChild className="h-9 px-3">
                  <a href={entry.anilistUrl} target="_blank" rel="noreferrer">
                    <span>AniList</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </div>

            <Button
              variant="destructive"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              data-testid="drawer-delete-btn"
              className="h-9 px-3.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {entry.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the title and your progress from your library. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirm-delete-btn"
              onClick={async () => {
                setConfirmDelete(false);
                await onDelete(entry.id);
              }}
            >
              Delete title
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

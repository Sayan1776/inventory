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
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";
import {
  computeSeriesRollup,
  CONTENT_TYPES,
  formatRelativeDate,
  getActiveSeason,
  getProgressPercent,
  getMangaReadUrl,
  getReleaseLabel,
  getShortStatusLabel,
  getStatusVar,
  getUnitNoun,
  hasSeasons,
  isReadableFormat,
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

  if (propEntry && propEntry !== syncedEntry) {
    setSyncedEntry(propEntry);
    const activeS = getActiveSeason(propEntry);
    setDraftProgress(String(activeS ? activeS.currentProgress : propEntry.currentProgress));
    const activeTot = activeS ? activeS.totalProgress : propEntry.totalProgress;
    setDraftTotal(activeTot !== null && activeTot !== undefined ? String(activeTot) : "");
    setDraftNotes(propEntry.notes || "");
    if (propEntry.id !== syncedEntry?.id) {
      setConfirmDelete(false);
      setAddSeasonOpen(false);
      setNewSeasonLabel("");
      setNewSeasonTotal("");
      setSequelSuggestions([]);
      setSequelError(null);
      setSeasonAniQuery("");
      setSeasonAniResults([]);
    }
  }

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
  const ratio =
    displayTotal && displayTotal > 0
      ? Math.min(1, Math.max(0, displayProgress / displayTotal))
      : 0;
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
  const fill =
    percent !== null
      ? Math.max(displayProgress > 0 ? 0.03 : 0, ratio)
      : displayProgress > 0
        ? 0.4
        : 0;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="cover-tone p-0" style={coverVars(entry.accentColor)}>
          {/* Artwork header */}
          <div className="relative flex min-h-[248px] items-end overflow-hidden bg-[var(--bg-elevated)] p-6 pt-20 [contain:layout_paint]">
            {backdropUrl && (
              <img
                src={backdropUrl}
                alt=""
                aria-hidden="true"
                decoding="async"
                className={cn(
                  "pointer-events-none absolute inset-0 h-full w-full object-cover transform-gpu",
                  entry.bannerImage ? "opacity-80" : "scale-125 opacity-60 blur-lg"
                )}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, color-mix(in oklab, var(--bg-surface) 0%, transparent) 20%, var(--bg-surface) 100%)",
              }}
            />

            <div className="relative z-10 flex w-full items-end gap-5">
              <div className="aspect-[2/3] w-[96px] shrink-0 overflow-hidden rounded-[14px] bg-[var(--bg-interactive)] shadow-[0_24px_48px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/15">
                {entry.coverImage ? (
                  <img src={entry.coverImage} alt={entry.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="font-display flex h-full w-full items-center justify-center text-[28px] font-semibold text-[var(--ink-secondary)]">
                    {entry.title.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2 pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{meta.label}</Badge>
                  <Badge variant="outline">{getReleaseLabel(entry.releaseStatus, entry.contentType)}</Badge>
                  {entry.isSample && <Badge>Sample</Badge>}
                </div>
                <SheetTitle className="font-display text-[28px] font-semibold leading-[1.05] tracking-[-0.03em] head-balance text-[var(--ink-primary)]">
                  {entry.title}
                </SheetTitle>
                {entry.altTitle && entry.altTitle !== entry.title ? (
                  <SheetDescription className="truncate">{entry.altTitle}</SheetDescription>
                ) : (
                  <SheetDescription className="sr-only">Details for {entry.title}</SheetDescription>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-7 px-6 pb-6 pt-2">
            {/* Progress */}
            <div className="space-y-4 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5">
              {nested && activeSeason && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                    <Layers className="h-3.5 w-3.5 text-[var(--tone)]" />
                    {activeSeason.label}
                  </span>
                  <span className="num text-[var(--ink-muted)]">
                    {entry.currentProgress}
                    {entry.totalProgress ? ` / ${entry.totalProgress}` : ""} total
                    {seriesPercent !== null ? ` (${seriesPercent}%)` : ""}
                  </span>
                </div>
              )}

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 text-[14px] text-[var(--ink-secondary)]">
                  <span className="num font-display mr-1.5 text-[44px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink-primary)]">
                    {displayProgress}
                  </span>
                  {displayTotal
                    ? `of ${displayTotal} ${noun}s ${entry.contentType === "anime" ? "watched" : "read"}`
                    : `${noun}${displayProgress === 1 ? "" : "s"} ${entry.contentType === "anime" ? "watched" : "read"}`}
                </div>
                {percent !== null && (
                  <span className="num text-[15px] font-semibold text-[var(--ink-primary)]">{percent}%</span>
                )}
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-interactive)]">
                <div className="av-fill" style={{ transform: `scaleX(${fill})` }} />
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  disabled={displayProgress <= 0}
                  onClick={() => onDecrement(entry, activeSeason?.id)}
                  aria-label="Decrement progress by 1"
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
                  className="num w-20 text-center"
                />

                <Button
                  type="button"
                  disabled={isAtMax}
                  onClick={() => onIncrement(entry, activeSeason?.id)}
                  data-testid="drawer-increment-btn"
                  className="flex-1"
                >
                  {!isAtMax && <Plus className="h-4 w-4" strokeWidth={2.5} />}
                  <span>
                    {isAtMax
                      ? "Completed"
                      : `${meta.unitLabel} ${displayProgress + 1} ${entry.contentType === "anime" ? "watched" : "read"}`}
                  </span>
                </Button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <label
                  htmlFor="drawer-total-input"
                  className="min-w-0 truncate text-[12.5px] font-medium text-[var(--ink-secondary)]"
                >
                  Total {noun}s{nested && activeSeason ? ` · ${activeSeason.label}` : ""}
                </label>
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
                  className="num h-8 w-24 shrink-0 text-center text-[13px]"
                />
              </div>
            </div>

            {/* Nested Seasons / Parts */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--ink-secondary)]">
                  <span>{entry.contentType === "anime" ? "Seasons" : "Parts & sequels"}</span>
                  {nested && entry.seasons && (
                    <span className="num text-[var(--ink-muted)]">{entry.seasons.length}</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="rounded-full"
                  onClick={handleToggleAddSeason}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{addSeasonOpen ? "Close" : "Add season"}</span>
                </Button>
              </div>

              {nested && entry.seasons && (
                <div className="space-y-2">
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
                          "flex items-center gap-2 rounded-[var(--r-md)] border px-3 py-2.5 transition-colors",
                          isSelected
                            ? "border-[var(--tone)] bg-[var(--bg-elevated)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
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
                            <span className="truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                              {s.label}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 pl-4 text-[12px] text-[var(--ink-muted)]">
                            <span>{getShortStatusLabel(s.personalStatus, entry.contentType)}</span>
                            <span className="num text-[var(--ink-secondary)]">
                              {meta.unitLabel} {s.currentProgress}
                              {s.totalProgress ? `/${s.totalProgress}` : " / TBA"}
                            </span>
                            {s.seasonYear ? <span>{s.seasonYear}</span> : null}
                          </div>
                        </button>

                        {!sAtMax && s.personalStatus !== "completed" && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 rounded-full px-2.5"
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
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-interactive)] hover:text-[var(--ink-primary)]"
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
                            <span className="shrink-0 rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-[12px] font-medium">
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
            </div>

            {/* Shelf */}
            <div className="space-y-2.5">
              <div className="text-[13px] font-medium text-[var(--ink-secondary)]" id="shelf-label">
                {nested && activeSeason ? `Shelf (${activeSeason.label})` : "Shelf"}
              </div>
              <div role="radiogroup" aria-labelledby="shelf-label" className="flex flex-wrap gap-2">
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
                        "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors duration-150",
                        selected
                          ? "text-[var(--ink-primary)]"
                          : "border-[var(--border-subtle)] bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
                      )}
                      style={
                        selected
                          ? {
                              borderColor: `color-mix(in oklab, ${color} 55%, transparent)`,
                              background: `color-mix(in oklab, ${color} 14%, transparent)`,
                            }
                          : undefined
                      }
                    >
                      <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />
                      {getShortStatusLabel(status, entry.contentType)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Genres */}
            {entry.genre && (
              <div className="flex flex-wrap gap-1.5">
                {entry.genre.split(",").map((g) => (
                  <Badge key={g.trim()}>{g.trim()}</Badge>
                ))}
              </div>
            )}

            {/* Weekly release day (great for Manga/Manhwa schedule tracking) */}
            {(readable || entry.releaseDay || entry.releaseStatus === "airing" || entry.releaseStatus === "ongoing") && (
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
                <div className="flex flex-wrap gap-1.5">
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
                          "h-8 cursor-pointer rounded-full border px-3 text-[12.5px] font-medium transition-colors",
                          active
                            ? "border-[var(--tone)] bg-[color-mix(in_oklab,var(--tone)_16%,transparent)] text-[var(--ink-primary)]"
                            : "border-[var(--border-subtle)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                        )}
                      >
                        {wd.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Rating */}
            <RatingSlider
              id="drawer-rating-slider"
              label="Your rating"
              value={entry.rating ?? null}
              onCommit={(next) => void onUpdateEntry(entry.id, { rating: next })}
            />

            {/* Notes */}
            <div className="space-y-2">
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
            </div>

            <div className="num text-[13px] text-[var(--ink-muted)]">
              Updated {formatRelativeDate(entry.updatedAt)}
            </div>
          </div>

          {/* Actions */}
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="flex flex-wrap items-center gap-2">
              {readable && (
                <Button asChild data-testid="drawer-read-btn">
                  <a href={getMangaReadUrl(entry.title)} target="_blank" rel="noreferrer">
                    <BookOpen className="h-4 w-4" />
                    <span>Read</span>
                  </a>
                </Button>
              )}
              <Button variant="secondary" onClick={() => onEdit(entry)}>
                <Pencil className="h-4 w-4" />
                <span>Edit</span>
              </Button>
              {entry.anilistUrl && (
                <Button variant="ghost" asChild>
                  <a href={entry.anilistUrl} target="_blank" rel="noreferrer">
                    <span>AniList</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </div>

            <Button variant="destructive" onClick={() => setConfirmDelete(true)} data-testid="drawer-delete-btn">
              <Trash2 className="h-4 w-4" />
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

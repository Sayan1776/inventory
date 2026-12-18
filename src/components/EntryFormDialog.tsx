import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Layers, Loader2, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RatingSlider } from "@/components/ui/rating-slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchAniListSeasonChain,
  searchAniListMedia,
  type AniListSeasonCandidate,
  type AniListSuggestion,
} from "@/lib/anilist";
import { cn } from "@/lib/utils";
import {
  CONTENT_TYPES,
  computeSeriesRollup,
  isReadableFormat,
  normalizeRating,
  RELEASE_STATUS_META,
  sanitizeExternalUrl,
  WEEKDAYS,
  type ContentType,
  type LibraryEntry,
  type PersonalStatus,
  type ReleaseStatus,
  type SeasonEntry,
  type Weekday,
} from "@/types/library";

interface EntryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEntry: LibraryEntry | null;
  prefillSuggestion?: AniListSuggestion | null;
  onSave: (
    payload: Omit<LibraryEntry, "id" | "updatedAt"> & { id?: string }
  ) => Promise<void>;
}

export function EntryFormDialog({
  open,
  onOpenChange,
  initialEntry,
  prefillSuggestion,
  onSave,
}: EntryFormDialogProps) {
  const isEditing = Boolean(initialEntry);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [aniQuery, setAniQuery] = useState("");
  const [aniFilterType, setAniFilterType] = useState<ContentType | "all">("all");
  const [aniResults, setAniResults] = useState<AniListSuggestion[]>([]);
  const [aniLoading, setAniLoading] = useState(false);
  const [aniError, setAniError] = useState<string | null>(null);

  const [chainLoading, setChainLoading] = useState(false);
  const [chainCandidates, setChainCandidates] = useState<AniListSeasonCandidate[]>([]);
  const [selectedChainIds, setSelectedChainIds] = useState<number[]>([]);
  const [chainTotals, setChainTotals] = useState<Record<number, string>>({});
  const [nestSeasons, setNestSeasons] = useState(true);
  const [includeSideFormats, setIncludeSideFormats] = useState(false);
  const chainReqRef = useRef(0);

  const [title, setTitle] = useState("");
  const [altTitle, setAltTitle] = useState("");
  const [contentType, setContentType] = useState<ContentType>("anime");
  const [personalStatus, setPersonalStatus] =
    useState<PersonalStatus>("in_progress");
  const [releaseStatus, setReleaseStatus] = useState<ReleaseStatus>("airing");
  const [currentProgress, setCurrentProgress] = useState("0");
  const [totalProgress, setTotalProgress] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [genre, setGenre] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [accentColor, setAccentColor] = useState("");
  const [anilistId, setAnilistId] = useState<number | undefined>(undefined);
  const [anilistUrl, setAnilistUrl] = useState<string | undefined>(undefined);
  const [releaseDay, setReleaseDay] = useState<Weekday | "none">("none");
  const [readUrl, setReadUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    chainReqRef.current += 1;
    setAniQuery("");
    setAniResults([]);
    setAniError(null);
    setChainLoading(false);
    setChainCandidates([]);
    setSelectedChainIds([]);
    setChainTotals({});
    setNestSeasons(true);
    setIncludeSideFormats(false);
    setFormError(null);

    if (initialEntry) {
      setTitle(initialEntry.title);
      setAltTitle(initialEntry.altTitle || "");
      setContentType(initialEntry.contentType);
      setPersonalStatus(initialEntry.personalStatus);
      setReleaseStatus(initialEntry.releaseStatus);
      setCurrentProgress(String(initialEntry.currentProgress));
      setTotalProgress(
        initialEntry.totalProgress !== null &&
          initialEntry.totalProgress !== undefined
          ? String(initialEntry.totalProgress)
          : ""
      );
      setRating(
        initialEntry.rating !== null && initialEntry.rating !== undefined
          ? normalizeRating(initialEntry.rating)
          : null
      );
      setGenre(initialEntry.genre || "");
      setCoverImage(initialEntry.coverImage || "");
      setBannerImage(initialEntry.bannerImage || "");
      setAccentColor(initialEntry.accentColor || "");
      setAnilistId(initialEntry.anilistId);
      setAnilistUrl(initialEntry.anilistUrl);
      setReleaseDay(initialEntry.releaseDay || "none");
      setReadUrl(initialEntry.readUrl || "");
      setNotes(initialEntry.notes || "");
    } else {
      setTitle("");
      setAltTitle("");
      setContentType("anime");
      setPersonalStatus("in_progress");
      setReleaseStatus("airing");
      setCurrentProgress("0");
      setTotalProgress("");
      setRating(null);
      setGenre("");
      setCoverImage("");
      setBannerImage("");
      setAccentColor("");
      setAnilistId(undefined);
      setAnilistUrl(undefined);
      setReleaseDay("none");
      setReadUrl("");
      setNotes("");
      if (prefillSuggestion) {
        applySuggestion(prefillSuggestion, true);
      }
    }
  }, [open, initialEntry, prefillSuggestion]);

  useEffect(() => {
    if (!open || aniQuery.trim().length < 2) {
      setAniResults([]);
      setAniError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setAniLoading(true);
      setAniError(null);
      try {
        const results = await searchAniListMedia(
          aniQuery,
          aniFilterType === "all" ? undefined : aniFilterType
        );
        setAniResults(results);
      } catch (err) {
        setAniError(
          err instanceof Error ? err.message : "Could not reach AniList."
        );
      } finally {
        setAniLoading(false);
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [open, aniQuery, aniFilterType]);

  function applySuggestion(s: AniListSuggestion, fromPrefill = false) {
    setTitle(s.title);
    setAltTitle(s.altTitle || "");
    setContentType(s.contentType);
    setReleaseStatus(s.releaseStatus);
    setTotalProgress(s.totalProgress !== null ? String(s.totalProgress) : "");
    if (!fromPrefill && personalStatus === "completed" && s.totalProgress !== null && s.totalProgress > 0) {
      setCurrentProgress(String(s.totalProgress));
    }
    setGenre(s.genre || "");
    setCoverImage(s.coverImage || "");
    setBannerImage(s.bannerImage || "");
    setAccentColor(s.accentColor || "");
    setAnilistId(s.anilistId);
    setAnilistUrl(s.anilistUrl);
    setAniResults([]);
    setAniQuery("");
    setFormError(null);
    setChainCandidates([]);
    setSelectedChainIds([]);
    setChainTotals({});

    const reqId = ++chainReqRef.current;
    setChainLoading(true);
    void fetchAniListSeasonChain(s.anilistId)
      .then((chain) => {
        if (chainReqRef.current !== reqId) return;
        if (chain.seasons.length > 1) {
          setChainCandidates(chain.seasons);
          const initialTotals: Record<number, string> = {};
          for (const c of chain.seasons) {
            initialTotals[c.anilistId] =
              c.totalProgress !== null && c.totalProgress !== undefined
                ? String(c.totalProgress)
                : "";
          }
          setChainTotals(initialTotals);
          const mainIds = chain.seasons.filter((c) => c.isMainFormat).map((c) => c.anilistId);
          const directIds = chain.seasons.filter((c) => c.isDirectChain).map((c) => c.anilistId);
          const defaultIds =
            mainIds.length >= 2
              ? mainIds
              : directIds.length >= 2
                ? directIds
                : chain.seasons.map((c) => c.anilistId);
          setSelectedChainIds(defaultIds);
          setNestSeasons(true);
          setIncludeSideFormats(defaultIds.length === chain.seasons.length);
          const first = chain.seasons.find((c) => c.anilistId === defaultIds[0]) || chain.seasons[0];
          setTitle(chain.seriesTitle);
          if (first.altTitle) setAltTitle(first.altTitle);
          if (first.coverImage) setCoverImage(first.coverImage);
          if (first.bannerImage) setBannerImage(first.bannerImage);
          if (first.accentColor) setAccentColor(first.accentColor);
          if (first.genre) setGenre(first.genre);
          setAnilistId(first.anilistId);
          setAnilistUrl(first.anilistUrl);
          setReleaseStatus(chain.seasons[chain.seasons.length - 1].releaseStatus);
        }
      })
      .catch(() => {
        // Silently keep single-entry flow if relation lookup fails
      })
      .finally(() => {
        if (chainReqRef.current === reqId) setChainLoading(false);
      });
  };

  const toggleChainSeason = (id: number) => {
    setSelectedChainIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleIncludeSideFormats = (include: boolean) => {
    setIncludeSideFormats(include);
    if (include) {
      setSelectedChainIds(chainCandidates.map((c) => c.anilistId));
    } else {
      const mainIds = chainCandidates.filter((c) => c.isMainFormat).map((c) => c.anilistId);
      const directIds = chainCandidates.filter((c) => c.isDirectChain).map((c) => c.anilistId);
      setSelectedChainIds(
        mainIds.length >= 2
          ? mainIds
          : directIds.length >= 2
            ? directIds
            : chainCandidates.map((c) => c.anilistId)
      );
    }
  };

  const handleShelfSelect = (nextStatus: PersonalStatus) => {
    setPersonalStatus(nextStatus);
    if (nextStatus === "completed") {
      const tot = Number.parseInt(totalProgress, 10);
      if (!Number.isNaN(tot) && tot > 0) {
        setCurrentProgress(String(tot));
      }
    }
  };

  const handleTotalChange = (nextTotal: string) => {
    setTotalProgress(nextTotal);
    if (personalStatus === "completed") {
      const tot = Number.parseInt(nextTotal, 10);
      if (!Number.isNaN(tot) && tot > 0) {
        setCurrentProgress(String(tot));
      }
    }
  };

  const handleTypeChange = (nextType: ContentType) => {
    setContentType(nextType);
    if (nextType === "anime" && releaseStatus === "ongoing") {
      setReleaseStatus("airing");
    } else if (nextType !== "anime" && releaseStatus === "airing") {
      setReleaseStatus("ongoing");
    }
  };

  const handleUploadCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError("Title is required.");
      return;
    }

    const editingNested = Boolean(initialEntry?.seasons && initialEntry.seasons.length > 0);
    const creatingNested = !isEditing && nestSeasons && chainCandidates.length > 1 && selectedChainIds.length > 1;

    if (creatingNested) {
      const chosen = chainCandidates.filter((c) => selectedChainIds.includes(c.anilistId));
      const seasons: SeasonEntry[] = chosen.map((c, idx) => {
        const seasonStatus: PersonalStatus =
          personalStatus === "in_progress"
            ? idx === 0
              ? "in_progress"
              : "planned"
            : personalStatus;
        const rawTotal = (chainTotals[c.anilistId] ?? "").trim();
        const parsedTotal = rawTotal === "" ? null : Number.parseInt(rawTotal, 10);
        const seasonTotal =
          parsedTotal !== null && !Number.isNaN(parsedTotal) && parsedTotal > 0
            ? parsedTotal
            : rawTotal === ""
              ? null
              : c.totalProgress;
        const seasonProgress =
          seasonStatus === "completed" && seasonTotal ? seasonTotal : 0;
        return {
          id: `season-${c.anilistId}`,
          label: c.suggestedLabel,
          anilistId: c.anilistId,
          anilistUrl: c.anilistUrl,
          format: c.format,
          seasonYear: c.seasonYear,
          coverImage: c.coverImage || undefined,
          releaseStatus: c.releaseStatus,
          personalStatus: seasonStatus,
          currentProgress: seasonProgress,
          totalProgress: seasonTotal,
        };
      });

      const rollup = computeSeriesRollup(seasons);
      const rat = rating !== null ? normalizeRating(rating) : null;

      setSaving(true);
      try {
        await onSave({
          title: cleanTitle,
          altTitle: altTitle.trim() || undefined,
          contentType,
          releaseStatus,
          ...rollup,
          rating: rat,
          genre: genre.trim() || undefined,
          coverImage: coverImage.trim() || undefined,
          bannerImage: bannerImage.trim() || undefined,
          accentColor: accentColor.trim() || undefined,
          anilistId,
          anilistUrl,
          releaseDay: releaseDay === "none" ? undefined : releaseDay,
          readUrl: isReadableFormat(contentType) ? sanitizeExternalUrl(readUrl) : undefined,
          notes: notes.trim() || undefined,
          isSample: false,
        });
        onOpenChange(false);
      } finally {
        setSaving(false);
      }
      return;
    }

    const cur = Number.parseInt(currentProgress || "0", 10);
    if (!editingNested && (Number.isNaN(cur) || cur < 0)) {
      setFormError("Current progress must be 0 or higher.");
      return;
    }

    const tot =
      totalProgress.trim() === "" ? null : Number.parseInt(totalProgress, 10);
    if (!editingNested && tot !== null && (Number.isNaN(tot) || tot < 1)) {
      setFormError("Total count must be a positive number or left blank.");
      return;
    }

    const rat = rating !== null ? normalizeRating(rating) : null;

    const clampedCur = tot !== null ? Math.min(cur, tot) : cur;
    const resolvedStatus: PersonalStatus = editingNested && initialEntry
      ? initialEntry.personalStatus
      : tot !== null && clampedCur >= tot && personalStatus === "in_progress"
        ? "completed"
        : personalStatus;

    setSaving(true);
    try {
      await onSave({
        id: initialEntry?.id,
        title: cleanTitle,
        altTitle: altTitle.trim() || undefined,
        contentType,
        personalStatus: resolvedStatus,
        releaseStatus,
        currentProgress:
          editingNested && initialEntry
            ? initialEntry.currentProgress
            : clampedCur,
        totalProgress:
          editingNested && initialEntry ? initialEntry.totalProgress : tot,
        seasons: initialEntry?.seasons,
        activeSeasonId: initialEntry?.activeSeasonId,
        rating: rat,
        genre: genre.trim() || undefined,
        coverImage: coverImage.trim() || undefined,
        bannerImage: bannerImage.trim() || undefined,
        accentColor: accentColor.trim() || undefined,
        anilistId,
        anilistUrl,
        releaseDay: releaseDay === "none" ? undefined : releaseDay,
        readUrl: isReadableFormat(contentType) ? sanitizeExternalUrl(readUrl) : undefined,
        notes: notes.trim() || undefined,
        isSample: false,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const typeMeta = CONTENT_TYPES[contentType];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit title" : "Add a title"}</DialogTitle>
          <DialogDescription>
            Search AniList for cover art and details, or fill it in yourself.
          </DialogDescription>
        </DialogHeader>

        {/* Live AniList Metadata Lookup */}
        {!isEditing && (
          <div className="min-w-0 space-y-3 overflow-hidden rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="anilist-search-input"
                className="text-[14px] font-semibold text-[var(--ink-primary)]"
              >
                Find it on AniList
              </label>
              <a
                href="https://anilist.co"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[13px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <span>Powered by AniList</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--ink-muted)]" />
                <Input
                  id="anilist-search-input"
                  value={aniQuery}
                  onChange={(e) => setAniQuery(e.target.value)}
                  placeholder="Search by title, e.g. Frieren"
                  className="bg-[var(--bg-surface)] pl-10"
                />
              </div>
              <div className="w-full sm:w-36">
                <Select
                  value={aniFilterType}
                  onValueChange={(v) => setAniFilterType(v as ContentType | "all")}
                >
                  <SelectTrigger aria-label="AniList format filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All formats</SelectItem>
                    <SelectItem value="anime">Anime</SelectItem>
                    <SelectItem value="manga">Manga</SelectItem>
                    <SelectItem value="manhwa">Manhwa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {aniLoading && (
              <div className="flex items-center gap-2 py-2 text-[13px] text-[var(--ink-secondary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Searching AniList…</span>
              </div>
            )}

            {aniError && (
              <p className="text-[13px] text-[var(--accent-danger)]">{aniError}</p>
            )}

            {aniResults.length > 0 && (
              <div className="max-h-56 w-full min-w-0 divide-y divide-[var(--border-subtle)] overflow-y-auto overflow-x-hidden rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                {aniResults.map((s) => (
                  <button
                    key={s.anilistId}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="flex w-full min-w-0 items-center gap-3 overflow-hidden p-2.5 text-left hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <img
                      src={s.coverImage}
                      alt={s.title}
                      className="h-14 w-10 shrink-0 rounded-[8px] object-cover bg-[var(--bg-elevated)]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                        {s.title}
                      </div>
                      <div className="truncate text-[13px] text-[var(--ink-secondary)]">
                        {CONTENT_TYPES[s.contentType].label}{" "}
                        {s.totalProgress ? `(${s.totalProgress} ${CONTENT_TYPES[s.contentType].unitLabel})` : "(Ongoing)"}
                        {s.seasonYear ? ` ${s.seasonYear}` : ""}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[var(--border-strong)] px-3 py-1 text-[13px] font-medium text-[var(--ink-primary)]">
                      Use
                    </span>
                  </button>
                ))}
              </div>
            )}

            {chainLoading && (
              <div className="flex items-center gap-2 pt-1 text-[13px] text-[var(--ink-secondary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Checking AniList for connected seasons…</span>
              </div>
            )}

            {chainCandidates.length > 1 && (
              <div className="min-w-0 space-y-3 overflow-hidden rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setNestSeasons((prev) => !prev)}
                    className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 text-left text-[13.5px] font-semibold text-[var(--ink-primary)]"
                  >
                    <span
                      className={cn(
                        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors",
                        nestSeasons
                          ? "border-[var(--action)] bg-[var(--action)] text-[var(--action-fg)]"
                          : "border-[var(--border-strong)] bg-transparent"
                      )}
                    >
                      {nestSeasons && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <Layers className="h-4 w-4 shrink-0 text-[var(--accent-default)]" />
                    <span className="min-w-0 break-words">
                      Nest {chainCandidates.length} connected releases under one title
                    </span>
                  </button>
                </div>

                {nestSeasons && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--ink-secondary)]">
                      <span>
                        {selectedChainIds.length} of {chainCandidates.length} selected as nested seasons
                      </span>
                      {chainCandidates.some((c) => !c.isMainFormat) && (
                        <button
                          type="button"
                          onClick={() => handleToggleIncludeSideFormats(!includeSideFormats)}
                          className="cursor-pointer rounded-[6px] px-2 py-0.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]"
                        >
                          {includeSideFormats ? "Main seasons only" : "Include movies, OVAs & related"}
                        </button>
                      )}
                    </div>

                    <div className="max-h-56 w-full min-w-0 divide-y divide-[var(--border-subtle)] overflow-y-auto overflow-x-hidden rounded-[var(--r-sm)] border border-[var(--border-subtle)]">
                      {chainCandidates.map((c) => {
                        const checked = selectedChainIds.includes(c.anilistId);
                        const unitLabel = CONTENT_TYPES[c.contentType].unitLabel;
                        return (
                          <div
                            key={c.anilistId}
                            className="flex w-full min-w-0 items-center gap-2 px-3 py-2 transition-colors hover:bg-[var(--bg-elevated)]"
                          >
                            <button
                              type="button"
                              onClick={() => toggleChainSeason(c.anilistId)}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                            >
                              <span
                                className={cn(
                                  "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border",
                                  checked
                                    ? "border-[var(--action)] bg-[var(--action)] text-[var(--action-fg)]"
                                    : "border-[var(--border-strong)] bg-transparent"
                                )}
                              >
                                {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                  {c.suggestedLabel}
                                </div>
                                <div className="truncate text-[12px] text-[var(--ink-muted)]">
                                  {c.format || CONTENT_TYPES[c.contentType].label}
                                  {c.seasonYear ? ` · ${c.seasonYear}` : ""}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <Input
                                type="number"
                                min={1}
                                value={chainTotals[c.anilistId] ?? ""}
                                onChange={(e) =>
                                  setChainTotals((prev) => ({
                                    ...prev,
                                    [c.anilistId]: e.target.value,
                                  }))
                                }
                                placeholder="TBA"
                                aria-label={`Total ${CONTENT_TYPES[c.contentType].unitFull.toLowerCase()} for ${c.suggestedLabel}`}
                                className={cn(
                                  "num h-8 w-16 px-2 text-center text-[12.5px]",
                                  !checked && "opacity-55"
                                )}
                              />
                              <span className="w-6 text-[11.5px] text-[var(--ink-muted)]">
                                {unitLabel}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
          {formError && (
            <div
              role="alert"
              className="rounded-[var(--r-md)] border border-[var(--accent-danger)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[13px] text-[var(--accent-danger)]"
            >
              {formError}
            </div>
          )}

          <div className="grid min-w-0 grid-cols-1 gap-4 *:min-w-0 sm:grid-cols-2">
            <div className="sm:col-span-2 ">
              <div className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">Details</div>
              <div className="mt-2 h-px bg-[var(--border-subtle)]" />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="entry-title" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Title
              </label>
              <Input
                id="entry-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Apothecary Diaries"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="entry-alt-title" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Alternative title (optional)
              </label>
              <Input
                id="entry-alt-title"
                value={altTitle}
                onChange={(e) => setAltTitle(e.target.value)}
                placeholder="Original or romaji title"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Format</label>
              <Select
                value={contentType}
                onValueChange={(v) => handleTypeChange(v as ContentType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="anime">Anime</SelectItem>
                  <SelectItem value="manga">Manga</SelectItem>
                  <SelectItem value="manhwa">Manhwa</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                Shelf
              </label>
              <Select
                value={personalStatus}
                onValueChange={(v) => handleShelfSelect(v as PersonalStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="in_progress">{typeMeta.activeVerb}</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="dropped">Dropped</SelectItem>
                  <SelectItem value="planned">{typeMeta.planLabel}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                Release status
              </label>
              <Select
                value={releaseStatus}
                onValueChange={(v) => setReleaseStatus(v as ReleaseStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(RELEASE_STATUS_META) as ReleaseStatus[]).map(
                    (status) => (
                      <SelectItem key={status} value={status}>
                        {RELEASE_STATUS_META[status].label}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="sm:col-span-2 mt-2">
              <div className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">Progress</div>
              <div className="mt-2 h-px bg-[var(--border-subtle)]" />
            </div>

            {Boolean(initialEntry?.seasons && initialEntry.seasons.length > 0) ||
            (!isEditing && nestSeasons && chainCandidates.length > 1 && selectedChainIds.length > 1) ? (
              <div className="sm:col-span-2 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-[13px] text-[var(--ink-secondary)]">
                {isEditing
                  ? `Progress is tracked per season (${initialEntry?.seasons?.length} seasons). Open the detail panel to update individual seasons.`
                  : `Importing ${selectedChainIds.length} nested seasons under "${title || "this series"}". You can adjust each season's episodes and shelf inside the detail panel.`}
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="entry-current" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                    {contentType === "anime"
                      ? "Last episode watched"
                      : "Last chapter read"}
                  </label>
                  <Input
                    id="entry-current"
                    type="number"
                    min={0}
                    value={currentProgress}
                    onChange={(e) => setCurrentProgress(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="entry-total" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                    {contentType === "anime"
                      ? "Total episodes (optional)"
                      : "Total chapters (optional)"}
                  </label>
                  <Input
                    id="entry-total"
                    type="number"
                    min={1}
                    value={totalProgress}
                    onChange={(e) => handleTotalChange(e.target.value)}
                    placeholder="Unknown"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <RatingSlider
                id="entry-rating"
                label="Rating (optional)"
                value={rating}
                onCommit={setRating}
              />
            </div>

            <div className="sm:col-span-2 mt-2">
              <div className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">Extras</div>
              <div className="mt-2 h-px bg-[var(--border-subtle)]" />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="entry-genre" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Genre (optional)
              </label>
              <Input
                id="entry-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Drama, Mystery"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                Release day (optional)
              </label>
              <Select
                value={releaseDay}
                onValueChange={(v) => setReleaseDay(v as Weekday | "none")}
              >
                <SelectTrigger aria-label="Weekly release day">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No schedule</SelectItem>
                  {WEEKDAYS.map((wd) => (
                    <SelectItem key={wd.id} value={wd.id}>
                      Every {wd.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="entry-cover" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Cover image (optional)
              </label>
              <div className="flex min-w-0 gap-2">
                <Input
                  id="entry-cover"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="Paste a link or upload"
                  className="min-w-0 flex-1"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadCover}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload</span>
                </Button>
              </div>
            </div>

            {isReadableFormat(contentType) && (
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="entry-read-url" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                  Direct reading link (optional)
                </label>
                <Input
                  id="entry-read-url"
                  type="url"
                  value={readUrl}
                  onChange={(e) => setReadUrl(e.target.value)}
                  placeholder="https://... (auto-resolves via MangaDex / official reader if blank)"
                />
              </div>
            )}

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="entry-notes" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Notes (optional)
              </label>
              <Textarea
                id="entry-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Where you stopped, what stood out"
              />
            </div>
          </div>

          <DialogFooter className="sticky bottom-0 -mx-5 -mb-5 flex-row justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:-mx-7 sm:-mb-7 sm:px-7 sm:pb-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving} data-testid="save-entry-btn">
              {saving ? "Saving" : isEditing ? "Save changes" : "Add to library"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

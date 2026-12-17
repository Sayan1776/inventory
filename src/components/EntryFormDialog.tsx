import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Search, Upload } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { searchAniListMedia, type AniListSuggestion } from "@/lib/anilist";
import {
  CONTENT_TYPES,
  RELEASE_STATUS_META,
  type ContentType,
  type LibraryEntry,
  type PersonalStatus,
  type ReleaseStatus,
} from "@/types/library";

interface EntryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEntry: LibraryEntry | null;
  onSave: (
    payload: Omit<LibraryEntry, "id" | "updatedAt"> & { id?: string }
  ) => Promise<void>;
}

export function EntryFormDialog({
  open,
  onOpenChange,
  initialEntry,
  onSave,
}: EntryFormDialogProps) {
  const isEditing = Boolean(initialEntry);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [aniQuery, setAniQuery] = useState("");
  const [aniFilterType, setAniFilterType] = useState<ContentType | "all">("all");
  const [aniResults, setAniResults] = useState<AniListSuggestion[]>([]);
  const [aniLoading, setAniLoading] = useState(false);
  const [aniError, setAniError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [altTitle, setAltTitle] = useState("");
  const [contentType, setContentType] = useState<ContentType>("anime");
  const [personalStatus, setPersonalStatus] =
    useState<PersonalStatus>("in_progress");
  const [releaseStatus, setReleaseStatus] = useState<ReleaseStatus>("airing");
  const [currentProgress, setCurrentProgress] = useState("0");
  const [totalProgress, setTotalProgress] = useState("");
  const [rating, setRating] = useState("");
  const [genre, setGenre] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [accentColor, setAccentColor] = useState("");
  const [anilistId, setAnilistId] = useState<number | undefined>(undefined);
  const [anilistUrl, setAnilistUrl] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAniQuery("");
    setAniResults([]);
    setAniError(null);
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
          ? String(initialEntry.rating)
          : ""
      );
      setGenre(initialEntry.genre || "");
      setCoverImage(initialEntry.coverImage || "");
      setBannerImage(initialEntry.bannerImage || "");
      setAccentColor(initialEntry.accentColor || "");
      setAnilistId(initialEntry.anilistId);
      setAnilistUrl(initialEntry.anilistUrl);
      setNotes(initialEntry.notes || "");
    } else {
      setTitle("");
      setAltTitle("");
      setContentType("anime");
      setPersonalStatus("in_progress");
      setReleaseStatus("airing");
      setCurrentProgress("0");
      setTotalProgress("");
      setRating("");
      setGenre("");
      setCoverImage("");
      setBannerImage("");
      setAccentColor("");
      setAnilistId(undefined);
      setAnilistUrl(undefined);
      setNotes("");
    }
  }, [open, initialEntry]);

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

  const applySuggestion = (s: AniListSuggestion) => {
    setTitle(s.title);
    setAltTitle(s.altTitle || "");
    setContentType(s.contentType);
    setReleaseStatus(s.releaseStatus);
    setTotalProgress(s.totalProgress !== null ? String(s.totalProgress) : "");
    setGenre(s.genre || "");
    setCoverImage(s.coverImage || "");
    setBannerImage(s.bannerImage || "");
    setAccentColor(s.accentColor || "");
    setAnilistId(s.anilistId);
    setAnilistUrl(s.anilistUrl);
    setAniResults([]);
    setAniQuery("");
    setFormError(null);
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

    const cur = Number.parseInt(currentProgress || "0", 10);
    if (Number.isNaN(cur) || cur < 0) {
      setFormError("Current progress must be 0 or higher.");
      return;
    }

    const tot =
      totalProgress.trim() === "" ? null : Number.parseInt(totalProgress, 10);
    if (tot !== null && (Number.isNaN(tot) || tot < 1)) {
      setFormError("Total count must be a positive number or left blank.");
      return;
    }

    const rat = rating.trim() === "" ? null : Number.parseInt(rating, 10);
    if (rat !== null && (Number.isNaN(rat) || rat < 1 || rat > 10)) {
      setFormError("Rating must be between 1 and 10.");
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: initialEntry?.id,
        title: cleanTitle,
        altTitle: altTitle.trim() || undefined,
        contentType,
        personalStatus,
        releaseStatus,
        currentProgress: tot !== null ? Math.min(cur, tot) : cur,
        totalProgress: tot,
        rating: rat,
        genre: genre.trim() || undefined,
        coverImage: coverImage.trim() || undefined,
        bannerImage: bannerImage.trim() || undefined,
        accentColor: accentColor.trim() || undefined,
        anilistId,
        anilistUrl,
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
          <div className="space-y-3 rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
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

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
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
              <div className="max-h-56 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                {aniResults.map((s) => (
                  <button
                    key={s.anilistId}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="flex w-full items-center gap-3 p-2.5 text-left hover:bg-[var(--bg-elevated)] cursor-pointer"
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
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && (
            <div
              role="alert"
              className="rounded-[var(--r-md)] border border-[var(--accent-danger)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[13px] text-[var(--accent-danger)]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                onValueChange={(v) => setPersonalStatus(v as PersonalStatus)}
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
                onChange={(e) => setTotalProgress(e.target.value)}
                placeholder="Unknown"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="entry-rating" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Rating, 1 to 10 (optional)
              </label>
              <Input
                id="entry-rating"
                type="number"
                min={1}
                max={10}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="Unrated"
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

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="entry-cover" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Cover image (optional)
              </label>
              <div className="flex gap-2">
                <Input
                  id="entry-cover"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="Paste a link or upload"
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

          <DialogFooter className="sticky bottom-0 -mx-6 -mb-6 flex-row justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-4 sm:-mx-7 sm:-mb-7 sm:px-7">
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

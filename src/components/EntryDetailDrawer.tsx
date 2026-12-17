import { useRef, useState } from "react";
import { BookOpen, ExternalLink, Minus, Pencil, Plus, Trash2 } from "lucide-react";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { coverVars } from "@/lib/colors";
import { cn } from "@/lib/utils";
import {
  CONTENT_TYPES,
  formatRelativeDate,
  getProgressPercent,
  getProgressRatio,
  getMangaReadUrl,
  getReleaseLabel,
  getShortStatusLabel,
  getStatusVar,
  getUnitNoun,
  isReadableFormat,
  type LibraryEntry,
  type PersonalStatus,
} from "@/types/library";

interface EntryDetailDrawerProps {
  entry: LibraryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateEntry: (id: string, patch: Partial<LibraryEntry>) => Promise<void>;
  onIncrement: (entry: LibraryEntry) => Promise<void>;
  onDecrement: (entry: LibraryEntry) => Promise<void>;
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
  const [draftNotes, setDraftNotes] = useState("");
  const [hoverRating, setHoverRating] = useState<number | null>(null);

  if (propEntry && propEntry !== syncedEntry) {
    setSyncedEntry(propEntry);
    setDraftProgress(String(propEntry.currentProgress));
    setDraftNotes(propEntry.notes || "");
    if (propEntry.id !== syncedEntry?.id) {
      setHoverRating(null);
      setConfirmDelete(false);
    }
  }

  if (!entry) return null;

  const meta = CONTENT_TYPES[entry.contentType];
  const percent = getProgressPercent(entry);
  const ratio = getProgressRatio(entry);
  const backdropUrl = entry.bannerImage || entry.coverImage;
  const isAtMax =
    entry.totalProgress !== null &&
    entry.totalProgress !== undefined &&
    entry.currentProgress >= entry.totalProgress;

  const commitProgressInput = async () => {
    const parsed = Number.parseInt(draftProgress, 10);
    if (Number.isNaN(parsed) || parsed < 0) {
      setDraftProgress(String(entry.currentProgress));
      return;
    }
    const clamped =
      entry.totalProgress !== null && entry.totalProgress !== undefined
        ? Math.min(parsed, entry.totalProgress)
        : parsed;
    if (clamped !== entry.currentProgress) {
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
      ? Math.max(entry.currentProgress > 0 ? 0.03 : 0, ratio)
      : entry.currentProgress > 0
        ? 0.4
        : 0;
  const shownRating = hoverRating ?? entry.rating ?? 0;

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
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 text-[14px] text-[var(--ink-secondary)]">
                  <span className="num font-display mr-1.5 text-[44px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink-primary)]">
                    {entry.currentProgress}
                  </span>
                  {entry.totalProgress
                    ? `of ${entry.totalProgress} ${noun}s ${entry.contentType === "anime" ? "watched" : "read"}`
                    : `${noun}${entry.currentProgress === 1 ? "" : "s"} ${entry.contentType === "anime" ? "watched" : "read"}`}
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
                  disabled={entry.currentProgress <= 0}
                  onClick={() => onDecrement(entry)}
                  aria-label="Decrement progress by 1"
                >
                  <Minus className="h-4 w-4" />
                </Button>

                <Input
                  type="number"
                  min={0}
                  max={entry.totalProgress ?? undefined}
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
                  onClick={() => onIncrement(entry)}
                  data-testid="drawer-increment-btn"
                  className="flex-1"
                >
                  {!isAtMax && <Plus className="h-4 w-4" strokeWidth={2.5} />}
                  <span>
                    {isAtMax ? "Completed" : `${meta.unitLabel} ${entry.currentProgress + 1} ${entry.contentType === "anime" ? "watched" : "read"}`}
                  </span>
                </Button>
              </div>
            </div>

            {/* Shelf */}
            <div className="space-y-2.5">
              <div className="text-[13px] font-medium text-[var(--ink-secondary)]" id="shelf-label">
                Shelf
              </div>
              <div role="radiogroup" aria-labelledby="shelf-label" className="flex flex-wrap gap-2">
                {STATUS_ORDER.map((status) => {
                  const selected = entry.personalStatus === status;
                  const color = getStatusVar(status, entry.contentType);
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        if (!selected) void onUpdateEntry(entry.id, { personalStatus: status });
                      }}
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

            {/* Rating */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-[var(--ink-secondary)]">Your rating</span>
                <span className="num font-semibold text-[var(--ink-primary)]">
                  {shownRating ? `${shownRating} / 10` : "Not rated"}
                </span>
              </div>
              <div
                className="grid grid-cols-10 gap-1.5"
                role="group"
                aria-label="Personal rating"
                onMouseLeave={() => setHoverRating(null)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                  const selected = entry.rating === num;
                  const filled = num <= shownRating;
                  return (
                    <button
                      key={num}
                      type="button"
                      onMouseEnter={() => setHoverRating(num)}
                      onClick={() => onUpdateEntry(entry.id, { rating: selected ? null : num })}
                      aria-label={`Rate ${num} out of 10`}
                      aria-pressed={selected}
                      className={cn(
                        "num h-9 cursor-pointer rounded-[10px] text-[13px] font-medium transition-colors duration-100",
                        filled
                          ? "bg-[var(--tone)] text-[var(--bg-canvas)]"
                          : "bg-[var(--bg-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      )}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>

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

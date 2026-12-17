export type ContentType = "anime" | "manga" | "manhwa";

export type PersonalStatus =
  | "in_progress"
  | "completed"
  | "on_hold"
  | "dropped"
  | "planned";

export type ReleaseStatus =
  | "ongoing"
  | "airing"
  | "completed"
  | "upcoming"
  | "hiatus";

export type NavSection =
  | "overview"
  | "library"
  | "reading"
  | "watching"
  | "completed"
  | "on_hold"
  | "dropped"
  | "planned";

export type SortKey = "updated" | "title" | "rating" | "progress";
export type ViewMode = "grid" | "list";
export type ThemeMode = "dark" | "light" | "system";

export interface LibraryEntry {
  id: string;
  title: string;
  altTitle?: string;
  coverImage?: string;
  bannerImage?: string;
  accentColor?: string;
  anilistId?: number;
  anilistUrl?: string;
  contentType: ContentType;
  personalStatus: PersonalStatus;
  releaseStatus: ReleaseStatus;
  currentProgress: number;
  totalProgress?: number | null;
  genre?: string;
  rating?: number | null;
  updatedAt: string;
  notes?: string;
  isSample?: boolean;
}

export interface LibraryDatabase {
  version: number;
  prefs: {
    theme: ThemeMode;
  };
  entries: LibraryEntry[];
  dbPath?: string;
}

export const CONTENT_TYPES: Record<
  ContentType,
  { label: string; singular: string; unitLabel: string; unitFull: string; activeVerb: string; planLabel: string }
> = {
  anime: {
    label: "Anime",
    singular: "Anime",
    unitLabel: "Ep.",
    unitFull: "Episodes",
    activeVerb: "Currently Watching",
    planLabel: "Plan to Watch",
  },
  manga: {
    label: "Manga",
    singular: "Manga",
    unitLabel: "Ch.",
    unitFull: "Chapters",
    activeVerb: "Currently Reading",
    planLabel: "Plan to Read",
  },
  manhwa: {
    label: "Manhwa",
    singular: "Manhwa",
    unitLabel: "Ch.",
    unitFull: "Chapters",
    activeVerb: "Currently Reading",
    planLabel: "Plan to Read",
  },
};

export const PERSONAL_STATUS_META: Record<
  PersonalStatus,
  { label: string; shortLabel: string }
> = {
  in_progress: { label: "In Progress", shortLabel: "Active" },
  completed: { label: "Completed", shortLabel: "Completed" },
  on_hold: { label: "On Hold", shortLabel: "On Hold" },
  dropped: { label: "Dropped", shortLabel: "Dropped" },
  planned: { label: "Plan to Start", shortLabel: "Planned" },
};

export const RELEASE_STATUS_META: Record<ReleaseStatus, { label: string }> = {
  ongoing: { label: "Ongoing" },
  airing: { label: "Currently Airing" },
  completed: { label: "Completed" },
  upcoming: { label: "Upcoming" },
  hiatus: { label: "Hiatus" },
};

export function getPersonalStatusLabel(
  status: PersonalStatus,
  type: ContentType
): string {
  if (status === "in_progress") return CONTENT_TYPES[type].activeVerb;
  if (status === "planned") return CONTENT_TYPES[type].planLabel;
  return PERSONAL_STATUS_META[status].label;
}

export function getProgressRatio(entry: LibraryEntry): number {
  if (!entry.totalProgress || entry.totalProgress <= 0) return 0;
  return Math.min(1, Math.max(0, entry.currentProgress / entry.totalProgress));
}

export function getProgressPercent(entry: LibraryEntry): number | null {
  if (!entry.totalProgress || entry.totalProgress <= 0) return null;
  return Math.round(getProgressRatio(entry) * 100);
}

export function formatRelativeDate(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Colour token for a shelf. In-progress splits into watching (anime) and reading (manga, manhwa). */
export function getStatusVar(status: PersonalStatus, type: ContentType): string {
  if (status === "in_progress") {
    return type === "anime" ? "var(--st-watching)" : "var(--st-reading)";
  }
  return `var(--st-${status})`;
}

/** Short, plain label for chips and legends. */
export function getShortStatusLabel(status: PersonalStatus, type: ContentType): string {
  if (status === "in_progress") return type === "anime" ? "Watching" : "Reading";
  if (status === "planned") return "Planned";
  if (status === "on_hold") return "On hold";
  return PERSONAL_STATUS_META[status].label;
}

/** Release status wording that cannot be confused with the personal "Completed" shelf. */
export function getReleaseLabel(status: ReleaseStatus, type: ContentType): string {
  switch (status) {
    case "completed":
      return type === "anime" ? "Finished airing" : "Finished publishing";
    case "airing":
      return "Airing now";
    case "ongoing":
      return "Ongoing";
    case "upcoming":
      return "Upcoming";
    case "hiatus":
      return "On hiatus";
  }
}

export function getUnitNoun(type: ContentType, plural = false): string {
  const base = type === "anime" ? "episode" : "chapter";
  return plural ? `${base}s` : base;
}

export function isAtMaxProgress(entry: LibraryEntry): boolean {
  return (
    entry.totalProgress !== null &&
    entry.totalProgress !== undefined &&
    entry.currentProgress >= entry.totalProgress
  );
}

export function isReadableFormat(type: ContentType): boolean {
  return type === "manga" || type === "manhwa";
}

export function getMangaReadUrl(title: string): string {
  return `https://mangadot.net/search?search=${encodeURIComponent(title.trim().toLowerCase())}`;
}

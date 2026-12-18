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

export type AppRealm = "anivault" | "my_vault";

export type AniVaultTab = "schedule" | "recommendations";

export type NavSection =
  | "overview"
  | "library"
  | "reading"
  | "watching"
  | "completed"
  | "on_hold"
  | "dropped"
  | "planned";

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export const WEEKDAYS: Array<{ id: Weekday; label: string; shortLabel: string }> = [
  { id: "sun", label: "Sunday", shortLabel: "Sun" },
  { id: "mon", label: "Monday", shortLabel: "Mon" },
  { id: "tue", label: "Tuesday", shortLabel: "Tue" },
  { id: "wed", label: "Wednesday", shortLabel: "Wed" },
  { id: "thu", label: "Thursday", shortLabel: "Thu" },
  { id: "fri", label: "Friday", shortLabel: "Fri" },
  { id: "sat", label: "Saturday", shortLabel: "Sat" },
];

export function getWeekdayId(date: Date = new Date()): Weekday {
  return WEEKDAYS[date.getDay()].id;
}

export type SortKey = "updated" | "title" | "rating" | "progress";
export type ViewMode = "grid" | "list";
export type ThemeMode = "dark" | "light" | "system";

export interface SeasonEntry {
  id: string;
  label: string;
  anilistId?: number;
  anilistUrl?: string;
  format?: string;
  seasonYear?: number;
  coverImage?: string;
  releaseStatus: ReleaseStatus;
  personalStatus: PersonalStatus;
  currentProgress: number;
  totalProgress?: number | null;
}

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
  seasons?: SeasonEntry[];
  activeSeasonId?: string;
  genre?: string;
  rating?: number | null;
  releaseDay?: Weekday;
  readUrl?: string;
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

export function normalizeRating(value: number): number {
  const clamped = Math.min(10, Math.max(1, value));
  return Math.round(clamped * 10) / 10;
}

export function formatRating(value: number): string {
  return normalizeRating(value).toFixed(1);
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

export function sanitizeExternalUrl(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function getMangaReadUrl(title: string): string {
  return `https://mangadot.net/search?search=${encodeURIComponent(title.trim().toLowerCase())}`;
}

export function hasSeasons(entry: LibraryEntry): boolean {
  return Array.isArray(entry.seasons) && entry.seasons.length > 0;
}

export function getActiveSeason(entry: LibraryEntry): SeasonEntry | null {
  if (!entry.seasons || entry.seasons.length === 0) return null;
  if (entry.activeSeasonId) {
    const found = entry.seasons.find((s) => s.id === entry.activeSeasonId);
    if (found) return found;
  }
  return (
    entry.seasons.find((s) => s.personalStatus === "in_progress") ||
    entry.seasons.find((s) => s.personalStatus === "on_hold" || s.personalStatus === "planned") ||
    entry.seasons[entry.seasons.length - 1]
  );
}

export function computeSeriesRollup(
  seasons: SeasonEntry[],
  preferredActiveId?: string
): Pick<LibraryEntry, "seasons" | "activeSeasonId" | "currentProgress" | "totalProgress" | "personalStatus"> {
  const currentProgress = seasons.reduce((sum, s) => sum + Math.max(0, s.currentProgress), 0);
  const allHaveTotals =
    seasons.length > 0 &&
    seasons.every((s) => typeof s.totalProgress === "number" && s.totalProgress > 0);
  const totalProgress = allHaveTotals
    ? seasons.reduce((sum, s) => sum + (s.totalProgress as number), 0)
    : null;

  let personalStatus: PersonalStatus = "planned";
  if (seasons.some((s) => s.personalStatus === "in_progress")) {
    personalStatus = "in_progress";
  } else if (seasons.length > 0 && seasons.every((s) => s.personalStatus === "completed")) {
    personalStatus = "completed";
  } else if (seasons.some((s) => s.personalStatus === "on_hold")) {
    personalStatus = "on_hold";
  } else if (seasons.some((s) => s.personalStatus === "planned")) {
    personalStatus = "planned";
  } else if (seasons.length > 0 && seasons.every((s) => s.personalStatus === "dropped")) {
    personalStatus = "dropped";
  }

  const active =
    (preferredActiveId && seasons.find((s) => s.id === preferredActiveId)) ||
    seasons.find((s) => s.personalStatus === "in_progress") ||
    seasons.find((s) => s.personalStatus === "on_hold" || s.personalStatus === "planned") ||
    seasons[seasons.length - 1];

  return {
    seasons,
    activeSeasonId: active?.id,
    currentProgress,
    totalProgress,
    personalStatus,
  };
}

export function getDisplayProgress(entry: LibraryEntry): {
  current: number;
  total: number | null | undefined;
  seasonLabel?: string;
  seasonIndex?: number;
  seasonCount?: number;
  atMax: boolean;
} {
  const seasons = entry.seasons;
  if (seasons && seasons.length > 0) {
    const active = getActiveSeason(entry) || seasons[0];
    const idx = seasons.findIndex((s) => s.id === active.id);
    const activeAtMax =
      active.totalProgress !== null &&
      active.totalProgress !== undefined &&
      active.currentProgress >= active.totalProgress;
    const allCompleted = seasons.every(
      (s) =>
        s.personalStatus === "completed" ||
        (s.totalProgress !== null && s.totalProgress !== undefined && s.currentProgress >= s.totalProgress)
    );
    return {
      current: active.currentProgress,
      total: active.totalProgress,
      seasonLabel: active.label,
      seasonIndex: idx >= 0 ? idx + 1 : 1,
      seasonCount: seasons.length,
      atMax: activeAtMax && allCompleted,
    };
  }

  return {
    current: entry.currentProgress,
    total: entry.totalProgress,
    atMax: isAtMaxProgress(entry),
  };
}

export function buildProgressStepPatch(
  entry: LibraryEntry,
  delta: 1 | -1,
  targetSeasonId?: string
): {
  patch: Partial<LibraryEntry>;
  previous: Partial<LibraryEntry>;
  toastDetail: string;
} | null {
  const noun = getUnitNoun(entry.contentType);
  const unitCap = `${noun.charAt(0).toUpperCase()}${noun.slice(1)}`;
  const unitShort = CONTENT_TYPES[entry.contentType].unitLabel;

  if (entry.seasons && entry.seasons.length > 0) {
    const target =
      (targetSeasonId && entry.seasons.find((s) => s.id === targetSeasonId)) ||
      getActiveSeason(entry);
    if (!target) return null;

    const nextProgress =
      delta === 1
        ? target.totalProgress !== null && target.totalProgress !== undefined
          ? Math.min(target.totalProgress, target.currentProgress + 1)
          : target.currentProgress + 1
        : Math.max(0, target.currentProgress - 1);

    if (nextProgress === target.currentProgress) return null;

    let nextSeasonStatus = target.personalStatus;
    if (delta === 1) {
      if (target.personalStatus === "planned" || target.personalStatus === "on_hold") {
        nextSeasonStatus = "in_progress";
      }
      if (
        target.totalProgress &&
        nextProgress >= target.totalProgress &&
        nextSeasonStatus === "in_progress"
      ) {
        nextSeasonStatus = "completed";
      }
    }

    const nextSeasons = entry.seasons.map((s) =>
      s.id === target.id
        ? { ...s, currentProgress: nextProgress, personalStatus: nextSeasonStatus }
        : s
    );

    let preferredActive = target.id;
    let movedToNext: SeasonEntry | undefined;
    if (delta === 1 && nextSeasonStatus === "completed" && target.personalStatus !== "completed") {
      const targetIdx = nextSeasons.findIndex((s) => s.id === target.id);
      movedToNext = nextSeasons
        .slice(targetIdx + 1)
        .find((s) => s.personalStatus === "planned" || s.personalStatus === "on_hold" || s.personalStatus === "in_progress");
      if (!movedToNext) {
        movedToNext = nextSeasons.find(
          (s) => s.id !== target.id && (s.personalStatus === "in_progress" || s.personalStatus === "planned" || s.personalStatus === "on_hold")
        );
      }
      if (movedToNext) {
        preferredActive = movedToNext.id;
      }
    }

    const rollup = computeSeriesRollup(nextSeasons, preferredActive);
    const previous: Partial<LibraryEntry> = {
      seasons: entry.seasons,
      activeSeasonId: entry.activeSeasonId,
      currentProgress: entry.currentProgress,
      totalProgress: entry.totalProgress,
      personalStatus: entry.personalStatus,
    };

    const toastDetail =
      delta === 1 && nextSeasonStatus === "completed" && target.personalStatus !== "completed"
        ? movedToNext
          ? `${target.label} finished — next up: ${movedToNext.label}`
          : `Finished ${target.label}. ${unitShort} ${nextProgress} was the last one.`
        : `${target.label} · ${unitCap} ${nextProgress} logged`;

    return { patch: rollup, previous, toastDetail };
  }

  const nextProgress =
    delta === 1
      ? entry.totalProgress !== null && entry.totalProgress !== undefined
        ? Math.min(entry.totalProgress, entry.currentProgress + 1)
        : entry.currentProgress + 1
      : Math.max(0, entry.currentProgress - 1);

  if (nextProgress === entry.currentProgress) return null;

  let nextStatus = entry.personalStatus;
  if (delta === 1) {
    if (entry.personalStatus === "planned" || entry.personalStatus === "on_hold") {
      nextStatus = "in_progress";
    }
    if (
      entry.totalProgress &&
      nextProgress >= entry.totalProgress &&
      nextStatus === "in_progress"
    ) {
      nextStatus = "completed";
    }
  }

  const previous: Partial<LibraryEntry> = {
    currentProgress: entry.currentProgress,
    personalStatus: entry.personalStatus,
  };

  const toastDetail =
    delta === 1 && nextStatus === "completed" && entry.personalStatus !== "completed"
      ? `Finished. ${unitShort} ${nextProgress} was the last one.`
      : `${unitCap} ${nextProgress} logged`;

  return {
    patch: {
      currentProgress: nextProgress,
      personalStatus: nextStatus,
    },
    previous,
    toastDetail,
  };
}

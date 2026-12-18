import { cn } from "@/lib/utils";
import type { NavSection } from "@/types/library";

interface LibraryPulseProps {
  counts: Record<NavSection, number>;
  averageRating: number | null;
  onSelect: (section: NavSection) => void;
}

export function LibraryPulse({ counts, averageRating, onSelect }: LibraryPulseProps) {
  const segments: Array<{ id: NavSection; label: string; value: number; color: string }> = [
    { id: "watching", label: "Watching", value: counts.watching, color: "var(--st-watching)" },
    { id: "reading", label: "Reading", value: counts.reading, color: "var(--st-reading)" },
    { id: "planned", label: "Planned", value: counts.planned, color: "var(--st-planned)" },
    { id: "on_hold", label: "On hold", value: counts.on_hold, color: "var(--st-on_hold)" },
    { id: "completed", label: "Completed", value: counts.completed, color: "var(--st-completed)" },
    { id: "dropped", label: "Dropped", value: counts.dropped, color: "var(--st-dropped)" },
  ];
  const sum = segments.reduce((a, s) => a + s.value, 0);

  return (
    <section
      aria-label="Library shelves"
      className="space-y-4 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 sm:px-6 sm:py-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelect("library")}
          className="group flex cursor-pointer items-baseline gap-2.5 text-left"
        >
          <span className="num font-display text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--ink-primary)]">
            {counts.library}
          </span>
          <span className="text-[14px] text-[var(--ink-secondary)] transition-colors group-hover:text-[var(--ink-primary)]">
            {counts.library === 1 ? "title in vault" : "titles in vault"}
          </span>
          {averageRating !== null && (
            <span className="num ml-1 rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[12.5px] font-medium text-[var(--ink-secondary)]">
              {averageRating.toFixed(1)} avg
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {segments.map((s) => (
            <button
              key={s.id}
              type="button"
              data-stat-cell={s.id}
              onClick={() => onSelect(s.id)}
              className={cn(
                "group inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] transition-colors hover:bg-[var(--bg-elevated)] sm:gap-2 sm:px-3 sm:py-1.5 sm:text-[13px]",
                s.value === 0 && "opacity-55"
              )}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: s.color }}
              />
              <span className="text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]">
                {s.label}
              </span>
              <span className="num font-semibold text-[var(--ink-primary)]">{s.value}</span>
            </button>
          ))}
        </div>
      </div>

      <div
        className="flex h-1.5 w-full gap-[3px] overflow-hidden rounded-full bg-[var(--bg-elevated)] [contain:layout]"
        role="img"
        aria-label={segments
          .filter((s) => s.value > 0)
          .map((s) => `${s.value} ${s.label.toLowerCase()}`)
          .join(", ")}
      >
        {sum > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <span
                key={s.id}
                className="h-full rounded-full transition-[flex-grow] duration-500"
                style={{ flexGrow: s.value, flexBasis: 0, minWidth: 10, background: s.color }}
              />
            ))}
      </div>
    </section>
  );
}

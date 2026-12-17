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
      aria-label="Library summary"
      className="grid gap-6 rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 lg:grid-cols-[200px_1fr] lg:gap-10"
    >
      <button
        type="button"
        onClick={() => onSelect("library")}
        className="group flex cursor-pointer items-end gap-4 text-left lg:flex-col lg:items-start lg:justify-between"
      >
        <div>
          <div className="num font-display text-[56px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink-primary)]">
            {counts.library}
          </div>
          <div className="mt-1.5 text-[14px] text-[var(--ink-secondary)] transition-colors group-hover:text-[var(--ink-primary)]">
            {counts.library === 1 ? "title in your vault" : "titles in your vault"}
          </div>
        </div>
        {averageRating !== null && (
          <div className="ml-auto text-right lg:ml-0 lg:text-left">
            <div className="num text-[20px] font-semibold text-[var(--ink-primary)]">{averageRating.toFixed(1)}</div>
            <div className="text-[13px] text-[var(--ink-muted)]">average rating</div>
          </div>
        )}
      </button>

      <div className="min-w-0 space-y-5 self-center">
        <div
          className="flex h-3 w-full gap-[3px] overflow-hidden rounded-full bg-[var(--bg-elevated)]"
          role="img"
          aria-label={segments.filter((s) => s.value > 0).map((s) => `${s.value} ${s.label.toLowerCase()}`).join(", ")}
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

        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 xl:grid-cols-6">
          {segments.map((s) => (
            <button
              key={s.id}
              type="button"
              data-stat-cell={s.id}
              onClick={() => onSelect(s.id)}
              className={cn(
                "group flex cursor-pointer items-center gap-2.5 rounded-[var(--r-md)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-elevated)]",
                s.value === 0 && "opacity-60"
              )}
            >
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]">
                {s.label}
              </span>
              <span className="num text-[14px] font-semibold text-[var(--ink-primary)]">{s.value}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

import { ArrowUpRight } from "lucide-react";
import type { NavSection } from "@/types/library";

interface LibraryPulseProps {
  counts: Record<NavSection, number>;
  averageRating: number | null;
  onSelect: (section: NavSection) => void;
}

export function LibraryPulse({ counts, averageRating, onSelect }: LibraryPulseProps) {
  return (
    <section
      aria-label="Archive shelf ledger"
      className="av-tactile-card overflow-hidden rounded-[var(--r-xl)]"
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5 sm:py-4">
        <button
          type="button"
          onClick={() => onSelect("library")}
          className="group flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <span className="font-editorial block text-[13px] italic leading-tight text-[var(--ink-secondary)]">
              Vault Ledger
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="num font-display text-[26px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink-primary)] sm:text-[30px]">
                {counts.library}
              </span>
              <span className="truncate text-[12.5px] text-[var(--ink-secondary)] transition-colors group-hover:text-[var(--ink-primary)] sm:text-[13px]">
                {counts.library === 1 ? "title cataloged" : "titles cataloged"}
              </span>
            </div>
          </div>

          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--ink-primary)]" />
        </button>

        {averageRating !== null && (
          <div className="shrink-0 border-l border-[var(--border-subtle)] pl-4 text-right">
            <span className="block text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Mean
            </span>
            <span className="num font-display mt-0.5 block text-[20px] font-semibold leading-none tracking-[-0.03em] text-[var(--ink-primary)] sm:text-[22px]">
              {averageRating.toFixed(1)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

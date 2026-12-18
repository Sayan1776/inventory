import { useEffect, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatRating, normalizeRating } from "@/types/library";

interface RatingSliderProps {
  value: number | null;
  onCommit: (next: number | null) => void;
  label?: string;
  id?: string;
}

const DEFAULT_START = 5;

export function RatingSlider({
  value,
  onCommit,
  label = "Your rating",
  id = "rating-slider",
}: RatingSliderProps) {
  const [draft, setDraft] = useState<number | null>(value);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!draggingRef.current) {
      setDraft(value);
    }
  }, [value]);

  const isRated = draft !== null;
  const sliderVal = draft ?? DEFAULT_START;
  const ratio = (sliderVal - 1) / 9;

  const commit = (next: number | null) => {
    const normalized = next === null ? null : normalizeRating(next);
    setDraft(normalized);
    if (normalized !== value) {
      onCommit(normalized);
    }
  };

  const stepBy = (delta: number) => {
    const base = draft ?? DEFAULT_START;
    const next = draft === null ? DEFAULT_START : normalizeRating(base + delta);
    commit(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <label htmlFor={id} className="font-medium text-[var(--ink-secondary)]">
          {label}
        </label>
        <div className="flex items-center gap-2">
          {isRated && (
            <button
              type="button"
              onClick={() => commit(null)}
              aria-label="Clear rating"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[12px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
          <span className="num font-semibold text-[var(--ink-primary)]">
            {isRated ? (
              <>
                {formatRating(sliderVal)}
                <span className="font-normal text-[var(--ink-muted)]"> / 10</span>
              </>
            ) : (
              <span className="font-medium text-[var(--ink-muted)]">Not rated</span>
            )}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => stepBy(-0.1)}
          disabled={isRated && sliderVal <= 1}
          aria-label="Decrease rating by 0.1"
          className={cn(
            "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] transition-colors",
            "hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-40"
          )}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <div className="relative flex-1 pt-0.5">
          <div className="relative flex h-9 items-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 overflow-hidden rounded-full bg-[var(--bg-interactive)]"
            >
              {isRated && (
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `calc(10px + (100% - 20px) * ${ratio})`,
                    background: "var(--tone, var(--accent-default))",
                  }}
                />
              )}
            </div>

            <input
              id={id}
              type="range"
              min={1}
              max={10}
              step={0.1}
              value={sliderVal}
              data-unrated={!isRated ? "true" : undefined}
              aria-label="Rating out of 10"
              aria-valuetext={isRated ? `${formatRating(sliderVal)} out of 10` : "Not rated"}
              onPointerDown={() => {
                draggingRef.current = true;
              }}
              onChange={(e) => {
                const next = normalizeRating(Number(e.target.value));
                setDraft(next);
              }}
              onPointerUp={(e) => {
                if (!draggingRef.current) return;
                draggingRef.current = false;
                commit(Number(e.currentTarget.value));
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
                setDraft(value);
              }}
              onKeyUp={(e) => {
                if (
                  e.key === "ArrowLeft" ||
                  e.key === "ArrowRight" ||
                  e.key === "ArrowUp" ||
                  e.key === "ArrowDown" ||
                  e.key === "Home" ||
                  e.key === "End" ||
                  e.key === "PageUp" ||
                  e.key === "PageDown"
                ) {
                  commit(Number(e.currentTarget.value));
                }
              }}
              onBlur={(e) => {
                if (draggingRef.current) {
                  draggingRef.current = false;
                  commit(Number(e.currentTarget.value));
                }
              }}
              className="av-range relative z-10 h-9 w-full touch-pan-y"
            />
          </div>

          <div
            aria-hidden="true"
            className="num relative h-3.5 text-[11px] font-medium text-[var(--ink-muted)]"
          >
            <span className="absolute left-[10px] -translate-x-1/2">1</span>
            <span
              className="absolute -translate-x-1/2"
              style={{ left: "calc(10px + (100% - 20px) * 0.4444)" }}
            >
              5
            </span>
            <span className="absolute right-[10px] translate-x-1/2">10</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => stepBy(0.1)}
          disabled={isRated && sliderVal >= 10}
          aria-label="Increase rating by 0.1"
          className={cn(
            "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] transition-colors",
            "hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-40"
          )}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

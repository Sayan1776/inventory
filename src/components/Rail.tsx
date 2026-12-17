import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface RailProps {
  title: string;
  count?: number;
  actionLabel?: string;
  onAction?: () => void;
  children: ReactNode;
}

/** Fixed-width slot so posters keep one size inside a rail. */
export function RailItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("w-[140px] shrink-0 snap-start sm:w-[164px] lg:w-[176px]", className)}>{children}</div>
  );
}

export function Rail({ title, count, actionLabel, onAction, children }: RailProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  const childCount = Children.count(children);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, childCount]);

  const scrollByPage = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.82, behavior: "smooth" });
  };

  const fadeL = canPrev ? "transparent, #000 40px" : "#000, #000 40px";
  const fadeR = canNext ? "#000 calc(100% - 40px), transparent" : "#000 calc(100% - 40px), #000";
  const mask = `linear-gradient(90deg, ${fadeL}, ${fadeR})`;

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
          {title}
          {typeof count === "number" && (
            <span className="num ml-2.5 text-[15px] font-medium text-[var(--ink-muted)]">{count}</span>
          )}
        </h2>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="cursor-pointer rounded-[var(--r-sm)] px-2 py-1 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
          >
            {actionLabel}
          </button>
        )}
      </div>

      <div className="group/rail relative">
        <div
          ref={scroller}
          onScroll={measure}
          style={{ maskImage: mask, WebkitMaskImage: mask }}
          className="scrollbar-none -mx-4 -my-4 flex snap-x snap-proximity gap-4 overflow-x-auto px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
        >
          {children}
        </div>

        {([
          { dir: -1 as const, show: canPrev, Icon: ChevronLeft, side: "left-2", label: "Scroll left" },
          { dir: 1 as const, show: canNext, Icon: ChevronRight, side: "right-2", label: "Scroll right" },
        ]).map(({ dir, show, Icon, side, label }) => (
          <button
            key={dir}
            type="button"
            tabIndex={show ? 0 : -1}
            aria-label={label}
            onClick={() => scrollByPage(dir)}
            className={cn(
              "absolute top-[34%] z-10 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] opacity-0 shadow-lg transition-[opacity,background-color] duration-200 hover:bg-[var(--bg-interactive)] md:flex",
              side,
              show && "group-hover/rail:opacity-100 focus-visible:opacity-100",
              !show && "pointer-events-none"
            )}
          >
            <Icon className="h-5 w-5" />
          </button>
        ))}
      </div>
    </section>
  );
}

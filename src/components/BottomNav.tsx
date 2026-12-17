import { Home, Library, Plus, Rows3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavSection } from "@/types/library";

interface BottomNavProps {
  active: NavSection;
  onHome: () => void;
  onLibrary: () => void;
  onAdd: () => void;
  onShelves: () => void;
}

export function BottomNav({ active, onHome, onLibrary, onAdd, onShelves }: BottomNavProps) {
  const onShelf = active !== "overview" && active !== "library";

  const item = (
    label: string,
    Icon: typeof Home,
    isActive: boolean,
    onClick: () => void,
    testId?: string
  ) => (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium transition-colors",
        isActive ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]"
      )}
    >
      <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.3 : 1.85} />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
      <nav
        aria-label="Primary"
        className="pointer-events-auto mx-auto grid max-w-[360px] grid-cols-4 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-glass)] px-2 py-1.5 shadow-[var(--shadow-pop)] backdrop-blur-md"
      >
        {item("Home", Home, active === "overview", onHome)}
        {item("Library", Library, active === "library", onLibrary)}
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add title"
          data-testid="add-title-fab"
          className="mx-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--action)] text-[var(--action-fg)] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.65)] transition-transform active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
        </button>
        {item("Shelves", Rows3, onShelf, onShelves)}
      </nav>
    </div>
  );
}

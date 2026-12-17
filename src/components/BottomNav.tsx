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
        "flex h-14 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
        isActive ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)]"
      )}
    >
      <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
      {label}
    </button>
  );

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-glass)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 items-center">
        {item("Home", Home, active === "overview", onHome)}
        {item("Library", Library, active === "library", onLibrary)}
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add title"
          data-testid="add-title-fab"
          className="mx-auto -mt-5 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[var(--action)] text-[var(--action-fg)] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.6)] transition-transform active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
        </button>
        {item("Shelves", Rows3, onShelf, onShelves)}
      </div>
    </nav>
  );
}

import { Plus } from "lucide-react";

interface BottomNavProps {
  onAdd: () => void;
}

export function BottomNav({ onAdd }: BottomNavProps) {
  return (
    <div className="pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-40 sm:hidden">
      <button
        type="button"
        onClick={onAdd}
        aria-label="Add title"
        data-testid="add-title-fab"
        className="pointer-events-auto inline-flex h-12 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--action)] px-4 text-[14px] font-semibold text-[var(--action-fg)] shadow-[0_12px_30px_-8px_rgba(0,0,0,0.85)] ring-1 ring-white/15 transition-transform active:scale-95"
      >
        <Plus className="h-5 w-5" strokeWidth={2.5} />
        <span>Add</span>
      </button>
    </div>
  );
}

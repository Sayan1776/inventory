import { BookOpen, CalendarDays, Compass, Layers, LayoutGrid, Plus, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AniVaultTab, AppRealm, NavSection } from "@/types/library";

interface BottomNavProps {
  realm: AppRealm;
  aniVaultTab: AniVaultTab;
  activeSection: NavSection;
  onSelectAniVault: (tab: AniVaultTab) => void;
  onSelectSection: (section: NavSection) => void;
  onAdd: () => void;
}

type DockIcon = typeof LayoutGrid;

const VAULT_LEFT_TABS: Array<{ id: NavSection; label: string; icon: DockIcon }> = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "library", label: "Library", icon: Layers },
];

const VAULT_RIGHT_TABS: Array<{ id: NavSection; label: string; icon: DockIcon }> = [
  { id: "watching", label: "Watching", icon: Tv },
  { id: "reading", label: "Reading", icon: BookOpen },
];

export function BottomNav({
  realm,
  aniVaultTab,
  activeSection,
  onSelectAniVault,
  onSelectSection,
  onAdd,
}: BottomNavProps) {
  const isSubShelf =
    activeSection === "planned" ||
    activeSection === "on_hold" ||
    activeSection === "completed" ||
    activeSection === "dropped";

  const addButton = (
    <div className="flex items-center justify-center">
      <button
        type="button"
        onClick={onAdd}
        aria-label="Add title"
        data-testid="add-title-fab"
        className="inline-flex h-10 w-12 cursor-pointer items-center justify-center rounded-[var(--r-md)] bg-[var(--action)] text-[var(--action-fg)] shadow-[var(--shadow-primary)] transition-[transform,background-color] active:translate-y-px"
      >
        <Plus className="h-5 w-5" strokeWidth={2.25} />
      </button>
    </div>
  );

  const renderTabButton = (opts: {
    key: string;
    dataNav: string;
    label: string;
    icon: DockIcon;
    active: boolean;
    onClick: () => void;
  }) => {
    const Icon = opts.icon;
    return (
      <button
        key={opts.key}
        type="button"
        data-nav={opts.dataNav}
        aria-current={opts.active ? "page" : undefined}
        onClick={opts.onClick}
        className={cn(
          "relative flex h-14 cursor-pointer flex-col items-center justify-center gap-1 transition-colors",
          opts.active
            ? "text-[var(--ink-primary)]"
            : "text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-0 h-[2px] w-7 transition-opacity duration-200",
            opts.active ? "bg-[var(--ink-primary)] opacity-100" : "opacity-0"
          )}
        />
        <Icon className="h-[18px] w-[18px]" strokeWidth={opts.active ? 2.15 : 1.65} />
        <span
          className={cn(
            "text-[10.5px] leading-none tracking-[-0.01em]",
            opts.active ? "font-semibold" : "font-medium"
          )}
        >
          {opts.label}
        </span>
      </button>
    );
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-glass)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      {realm === "anivault" ? (
        <nav
          aria-label="AniVault mobile navigation"
          className="mx-auto grid max-w-[540px] grid-cols-3 items-center px-2"
        >
          {renderTabButton({
            key: "schedule",
            dataNav: "mobile-anivault-schedule",
            label: "Schedule",
            icon: CalendarDays,
            active: aniVaultTab === "schedule",
            onClick: () => onSelectAniVault("schedule"),
          })}
          {addButton}
          {renderTabButton({
            key: "recommendations",
            dataNav: "mobile-anivault-recommendations",
            label: "Discover",
            icon: Compass,
            active: aniVaultTab === "recommendations",
            onClick: () => onSelectAniVault("recommendations"),
          })}
        </nav>
      ) : (
        <nav
          aria-label="My-Vault mobile navigation"
          className="mx-auto grid max-w-[600px] grid-cols-5 items-center px-1"
        >
          {VAULT_LEFT_TABS.map((item) =>
            renderTabButton({
              key: item.id,
              dataNav: `mobile-${item.id}`,
              label: item.label,
              icon: item.icon,
              active:
                item.id === "library"
                  ? activeSection === "library" || isSubShelf
                  : activeSection === item.id,
              onClick: () => onSelectSection(item.id),
            })
          )}
          {addButton}
          {VAULT_RIGHT_TABS.map((item) =>
            renderTabButton({
              key: item.id,
              dataNav: `mobile-${item.id}`,
              label: item.label,
              icon: item.icon,
              active: activeSection === item.id,
              onClick: () => onSelectSection(item.id),
            })
          )}
        </nav>
      )}
    </div>
  );
}

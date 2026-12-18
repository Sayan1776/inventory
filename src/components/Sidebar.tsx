import {
  BookOpen,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Home,
  Library,
  MonitorPlay,
  PauseCircle,
  Settings,
  Sparkles,
  XCircle,
} from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { cn } from "@/lib/utils";
import type { AniVaultTab, AppRealm, NavSection, ThemeMode } from "@/types/library";

interface SidebarProps {
  realm: AppRealm;
  aniVaultTab: AniVaultTab;
  activeSection: NavSection;
  onSelectAniVault: (tab: AniVaultTab) => void;
  onSelectSection: (section: NavSection) => void;
  counts: Record<NavSection, number>;
  themeMode: ThemeMode;
  resolvedTheme: "dark" | "light";
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  backendConnected: boolean;
}

type NavItem = { id: NavSection; label: string; icon: typeof Home; color?: string };

const VAULT_PRIMARY_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "library", label: "Library", icon: Library },
];

const SHELF_ITEMS: NavItem[] = [
  { id: "watching", label: "Watching", icon: MonitorPlay, color: "var(--st-watching)" },
  { id: "reading", label: "Reading", icon: BookOpen, color: "var(--st-reading)" },
  { id: "planned", label: "Planned", icon: Bookmark, color: "var(--st-planned)" },
  { id: "on_hold", label: "On hold", icon: PauseCircle, color: "var(--st-on_hold)" },
  { id: "completed", label: "Completed", icon: CheckCircle2, color: "var(--st-completed)" },
  { id: "dropped", label: "Dropped", icon: XCircle, color: "var(--st-dropped)" },
];

export function SidebarContent({
  realm,
  aniVaultTab,
  activeSection,
  onSelectAniVault,
  onSelectSection,
  counts,
  onOpenSettings,
  backendConnected,
}: SidebarProps) {
  const renderVaultItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = realm === "my_vault" && activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectSection(item.id)}
        data-nav={item.id}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "group flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--r-md)] px-3 text-[14px] font-medium transition-colors duration-150",
          isActive
            ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon
            className="h-[18px] w-[18px] shrink-0"
            style={{ color: item.color ?? "currentColor" }}
            strokeWidth={isActive ? 2.25 : 1.9}
          />
          <span className="truncate">{item.label}</span>
        </span>
        <span
          className={cn(
            "num text-[13px]",
            isActive ? "text-[var(--ink-secondary)]" : "text-[var(--ink-muted)]"
          )}
        >
          {counts[item.id]}
        </span>
      </button>
    );
  };

  return (
    <div className="flex h-full flex-col justify-between bg-[var(--bg-canvas)] px-4 pb-5 pt-6 text-[var(--ink-primary)]">
      <div className="space-y-6 overflow-y-auto pr-1">
        <button
          type="button"
          onClick={() => onSelectAniVault("schedule")}
          className="flex cursor-pointer items-center gap-3 rounded-[var(--r-md)] px-2 text-left"
          aria-label="AniVault discovery"
        >
          <BrandMark />
          <span className="font-display text-[21px] font-semibold tracking-[-0.03em]">AniVault</span>
        </button>

        <nav className="space-y-6" aria-label="App navigation">
          <div className="space-y-1.5">
            <div className="px-3 text-[13px] font-medium text-[var(--ink-muted)]">AniVault</div>
            <div className="space-y-0.5">
              {(
                [
                  { id: "schedule", label: "Schedule", icon: CalendarDays },
                  { id: "recommendations", label: "Recommendations", icon: Sparkles },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isActive = realm === "anivault" && aniVaultTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectAniVault(id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex h-10 w-full cursor-pointer items-center gap-3 rounded-[var(--r-md)] px-3 text-[14px] font-medium transition-colors",
                      isActive
                        ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    <Icon
                      className="h-[18px] w-[18px] shrink-0"
                      style={isActive ? { color: "var(--accent-default)" } : undefined}
                      strokeWidth={isActive ? 2.25 : 1.9}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="px-3 text-[13px] font-medium text-[var(--ink-muted)]">My-Vault</div>
            <div className="space-y-0.5">{VAULT_PRIMARY_ITEMS.map(renderVaultItem)}</div>
          </div>

          <div className="space-y-1.5">
            <div className="px-3 text-[13px] font-medium text-[var(--ink-muted)]">Shelves</div>
            <div className="space-y-0.5">{SHELF_ITEMS.map(renderVaultItem)}</div>
          </div>
        </nav>
      </div>

      <div className="space-y-1 border-t border-[var(--border-subtle)] pt-4">
        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="settings-btn"
          className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-[var(--r-md)] px-3 text-[14px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.9} />
          <span>Settings</span>
        </button>
        <div
          className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] text-[var(--ink-muted)]"
          title={backendConnected ? "Connected to the local db.json API" : "Saved locally on this device"}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: backendConnected ? "var(--st-completed)" : "var(--st-watching)" }}
          />
          {backendConnected ? "Saved to db.json" : "Saved on this device"}
        </div>
      </div>
    </div>
  );
}

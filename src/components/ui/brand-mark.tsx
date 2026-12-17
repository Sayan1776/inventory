import { cn } from "@/lib/utils";

/** AniVault mark: a vault arch with a shelf bar, cut out of a solid tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <rect width="32" height="32" rx="10" fill="var(--action)" />
      <path
        d="M9.5 23V14.5a6.5 6.5 0 0 1 13 0V23"
        stroke="var(--action-fg)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M13 19.5h6" stroke="var(--action-fg)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

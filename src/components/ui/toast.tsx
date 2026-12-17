import { Check, X } from "lucide-react";

export interface ToastItem {
  id: string;
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToasterProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function Toaster({ toasts, onDismiss }: ToasterProps) {
  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="av-toast pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-[var(--r-lg)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 pl-3 pr-2 shadow-[var(--shadow-pop)]"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--st-completed)_18%,transparent)] text-[var(--st-completed)]">
            <Check className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-medium text-[var(--ink-primary)]">{t.title}</div>
            {t.detail && <div className="truncate text-[13px] text-[var(--ink-secondary)]">{t.detail}</div>}
          </div>
          {t.actionLabel && t.onAction && (
            <button
              type="button"
              onClick={() => {
                t.onAction?.();
                onDismiss(t.id);
              }}
              className="h-8 shrink-0 cursor-pointer rounded-[var(--r-sm)] px-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-interactive)]"
            >
              {t.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-interactive)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[96px] w-full resize-y rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5 text-[14px] leading-relaxed text-[var(--ink-primary)] shadow-[var(--shadow-inset)] placeholder:text-[var(--ink-muted)] transition-[border-color,box-shadow] duration-150 hover:border-[var(--border-strong)] focus-visible:border-[var(--accent-focus)] focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };

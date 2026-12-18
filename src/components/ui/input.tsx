import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-1 text-[14px] text-[var(--ink-primary)] shadow-[var(--shadow-inset)] placeholder:text-[var(--ink-muted)] transition-[border-color,box-shadow,background-color] duration-150 hover:border-[var(--border-strong)] focus-visible:border-[var(--accent-focus)] focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
